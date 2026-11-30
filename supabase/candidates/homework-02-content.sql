-- Candidate validation and allowlisted learner projection. No client-supplied keys/score trusted.
create function cri_homework_private.require(p_ok boolean,p_code text)
returns void language plpgsql immutable set search_path='' as $$
begin if p_ok is distinct from true then raise exception using errcode='22023',message=p_code;end if;end $$;
create function cri_homework_private.safe_id(p text)
returns boolean language sql immutable set search_path='' as $$select p~'^[A-Za-z0-9_-]{1,100}$' and p not in ('__proto__','constructor','prototype')$$;
create function cri_homework_private.txt(p jsonb,maxlen integer,nonempty boolean default true)
returns boolean language sql immutable set search_path='' as $$select jsonb_typeof(p)='string' and length(p#>>'{}')<=maxlen and (not nonempty or length(btrim(regexp_replace(normalize(p#>>'{}',NFKC),'[[:space:]]+',' ','g')))>0)$$;
create function cri_homework_private.int_between(p jsonb,lo integer,hi integer)
returns boolean language plpgsql immutable set search_path='' as $$
declare n numeric;begin if jsonb_typeof(p) is distinct from 'number' then return false;end if;n:=(p#>>'{}')::numeric;return n=trunc(n) and n between lo and hi;end $$;
create function cri_homework_private.number_between(p jsonb,lo numeric,hi numeric)
returns boolean language plpgsql immutable set search_path='' as $$
begin if jsonb_typeof(p) is distinct from 'number' then return false;end if;return (p#>>'{}')::numeric between lo and hi;end $$;
create function cri_homework_private.accepted(p jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare l text;x jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' then return false;end if;
 foreach l in array array['it','en'] loop
  if jsonb_typeof(p->l) is distinct from 'array' then return false;end if;
  if jsonb_array_length(p->l) not between 1 and 30 then return false;end if;
  for x in select value from jsonb_array_elements(p->l) loop if cri_homework_private.txt(x,500) is distinct from true then return false;end if;end loop;
 end loop;return true;
end $$;

create function cri_homework_private.project_document(p jsonb,p_course text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 s jsonb;b jsonb;o jsonb;r jsonb;v jsonb;pub jsonb;steps jsonb:='[]';blocks jsonb;opts jsonb;rows jsonb;
 ids text[]:='{}';module_ids text[]:='{}';option_ids text[];option_text text[];correct_ids text[];
 k text;typ text;n integer:=0;points integer:=0;normalized text;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object' and octet_length(p::text)<=1000000,'invalid-document');
 perform cri_homework_private.require(p->'schema'='1'::jsonb and cri_homework_private.safe_id(p->>'id') and p->>'courseId'=p_course,'invalid-course');
 perform cri_homework_private.require(cri_homework_private.txt(p->'title',200) and cri_homework_private.txt(p->'instructions',12000,false) and cri_homework_private.int_between(p->'minutes',1,600) and jsonb_typeof(p->'scored')='boolean','invalid-metadata');
 perform cri_homework_private.require(jsonb_typeof(p->'modules')='array','invalid-modules');
 perform cri_homework_private.require(jsonb_array_length(p->'modules')<=100,'invalid-modules');
 for v in select value from jsonb_array_elements(p->'modules') loop
  k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and cri_homework_private.safe_id(k) and not k=any(module_ids),'invalid-module');module_ids:=array_append(module_ids,k);
 end loop;
 perform cri_homework_private.require(jsonb_typeof(p->'steps')='array','invalid-steps');
 perform cri_homework_private.require(jsonb_array_length(p->'steps') between 1 and 50,'invalid-steps');
 for s in select value from jsonb_array_elements(p->'steps') loop
  k:=s->>'id';
  perform cri_homework_private.require(jsonb_typeof(s)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(s->'title',200) and jsonb_typeof(s->'blocks')='array','invalid-step');
  ids:=array_append(ids,k);blocks:='[]';
  perform cri_homework_private.require(jsonb_array_length(s->'blocks') between 1 and 100,'invalid-block-count');
  for b in select value from jsonb_array_elements(s->'blocks') loop
   k:=b->>'id';typ:=b->>'type';
   perform cri_homework_private.require(jsonb_typeof(b)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and typ in ('text','single','multiple','boolean','matching','ordering','completion','open','numeric','table-completion') and cri_homework_private.txt(b->'prompt',12000) and jsonb_typeof(b->'required')='boolean' and cri_homework_private.int_between(b->'points',0,100),'invalid-block');
   ids:=array_append(ids,k);
   pub:=jsonb_build_object('id',k,'type',typ,'prompt',b->'prompt','required',b->'required','points',b->'points');
   if typ='text' then perform cri_homework_private.require(b->'required'='false'::jsonb and b->'points'='0'::jsonb,'invalid-text');
   else n:=n+1;points:=points+(b->>'points')::integer;end if;
   if typ in ('single','multiple','boolean','matching','ordering') then
    perform cri_homework_private.require(jsonb_typeof(b->'options')='array','invalid-options');
    perform cri_homework_private.require(jsonb_array_length(b->'options') between 2 and 30 and (typ<>'boolean' or jsonb_array_length(b->'options')=2),'invalid-options');
    option_ids:='{}';option_text:='{}';opts:='[]';
    for o in select value from jsonb_array_elements(b->'options') loop
     k:=o->>'id';normalized:=lower(normalize(btrim(o->>'text'),NFKC));
     perform cri_homework_private.require(jsonb_typeof(o)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(o->'text',1000) and not normalized=any(option_text),'invalid-option');
     ids:=array_append(ids,k);option_ids:=array_append(option_ids,k);option_text:=array_append(option_text,normalized);
     opts:=opts||jsonb_build_array(jsonb_build_object('id',k,'text',o->'text'));
    end loop;
    pub:=pub||jsonb_build_object('options',opts);
    if typ='matching' then
     perform cri_homework_private.require(jsonb_typeof(b->'pairs')='array','invalid-pairs');
     perform cri_homework_private.require(jsonb_array_length(b->'pairs') between 2 and 30,'invalid-pairs');
     rows:='[]';
     for r in select value from jsonb_array_elements(b->'pairs') loop
      k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000) and r->>'answer'=any(option_ids),'invalid-pair');ids:=array_append(ids,k);
      rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt'));
     end loop;
     pub:=pub||jsonb_build_object('pairs',rows);
    else
     perform cri_homework_private.require(jsonb_typeof(b->'correct')='array','invalid-key');
     correct_ids:='{}';
     for v in select value from jsonb_array_elements(b->'correct') loop
      k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and k=any(option_ids) and not k=any(correct_ids),'invalid-key');correct_ids:=array_append(correct_ids,k);
     end loop;
     perform cri_homework_private.require(cardinality(correct_ids)>0 and (typ not in ('single','boolean') or cardinality(correct_ids)=1) and (typ<>'ordering' or cardinality(correct_ids)=cardinality(option_ids)),'invalid-key');
    end if;
   elsif typ='completion' then perform cri_homework_private.require(cri_homework_private.accepted(b->'accepted'),'invalid-accepted');
   elsif typ='open' then perform cri_homework_private.require(cri_homework_private.txt(b->'rubric',12000),'invalid-rubric');
   elsif typ='numeric' then
    perform cri_homework_private.require(cri_homework_private.number_between(b->'expected',-1000000000000,1000000000000) and cri_homework_private.number_between(b->'tolerance',0,1000000000000) and cri_homework_private.txt(b->'unit',80,false),'invalid-numeric');
    pub:=pub||jsonb_build_object('unit',b->'unit');
   elsif typ='table-completion' then
    perform cri_homework_private.require(jsonb_typeof(b->'columns')='array' and jsonb_typeof(b->'rows')='array' and jsonb_typeof(b->'partialCredit')='boolean','invalid-table');
    perform cri_homework_private.require(jsonb_array_length(b->'columns')=2 and jsonb_array_length(b->'rows') between 2 and 20,'invalid-table');
    for v in select value from jsonb_array_elements(b->'columns') loop perform cri_homework_private.require(cri_homework_private.txt(v,120),'invalid-column');end loop;
    rows:='[]';
    for r in select value from jsonb_array_elements(b->'rows') loop
     k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000) and cri_homework_private.accepted(r->'accepted'),'invalid-row');ids:=array_append(ids,k);
     rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt'));
    end loop;
    pub:=pub||jsonb_build_object('columns',b->'columns','rows',rows,'partialCredit',b->'partialCredit');
   end if;
   blocks:=blocks||jsonb_build_array(pub);
  end loop;
  steps:=steps||jsonb_build_array(jsonb_build_object('id',s->'id','title',s->'title','blocks',blocks));
 end loop;
 perform cri_homework_private.require(n>0 and (p->'scored'='false'::jsonb or points>0),'no-assessable-exercises');
 return jsonb_build_object('schema',1,'id',p->'id','courseId',p->'courseId','title',p->'title','instructions',p->'instructions','modules',p->'modules','minutes',p->'minutes','scored',p->'scored','steps',steps);
end $$;

create function cri_homework_private.validate_responses(p_doc jsonb,p_responses jsonb,p_final boolean)
returns void language plpgsql immutable set search_path='' as $$
declare b jsonb;v jsonb;entry record;typ text;k text;allowed text[];seen text[];slots text[];complete boolean;numval numeric;
begin
 perform cri_homework_private.require(jsonb_typeof(p_responses)='object' and octet_length(p_responses::text)<=500000,'invalid-responses');
 for entry in select key,value from jsonb_each(p_responses) loop
  select x.block into b from jsonb_array_elements(p_doc->'steps') s cross join lateral jsonb_array_elements(s.value->'blocks') x(block) where x.block->>'id'=entry.key and x.block->>'type'<>'text';
  perform cri_homework_private.require(b is not null,'unknown-response');
  v:=entry.value;typ:=b->>'type';
  if typ in ('single','multiple','boolean','ordering','matching') then
   select array_agg(value->>'id') into allowed from jsonb_array_elements(b->'options');
  end if;
  if typ in ('single','boolean') then perform cri_homework_private.require(jsonb_typeof(v)='string' and (v#>>'{}')=any(allowed),'invalid-choice');
  elsif typ in ('multiple','ordering') then
   perform cri_homework_private.require(jsonb_typeof(v)='array','invalid-selection');seen:='{}';
   for k in select value#>>'{}' from jsonb_array_elements(v) loop perform cri_homework_private.require(k=any(allowed) and not k=any(seen),'invalid-selection');seen:=array_append(seen,k);end loop;
   perform cri_homework_private.require(not exists(select 1 from jsonb_array_elements(v) z where jsonb_typeof(z.value)<>'string'),'invalid-selection');
  elsif typ in ('open','completion') then perform cri_homework_private.require(cri_homework_private.txt(v,12000,false),'invalid-text-response');
  elsif typ='numeric' then perform cri_homework_private.require(cri_homework_private.txt(v,64,false),'invalid-number-response');
  elsif typ in ('matching','table-completion') then
   perform cri_homework_private.require(jsonb_typeof(v)='object','invalid-slots');
   select array_agg(value->>'id') into slots from jsonb_array_elements(case when typ='matching' then b->'pairs' else b->'rows' end);
   perform cri_homework_private.require(not exists(select 1 from jsonb_each(v) z where not z.key=any(slots) or (case when typ='matching' then jsonb_typeof(z.value)='string' and (z.value#>>'{}')=any(allowed) else cri_homework_private.txt(z.value,500,false) end) is distinct from true),'invalid-slot');
  else raise exception using errcode='22023',message='unknown-exercise';end if;
 end loop;
 if p_final then
  for b in select x.block from jsonb_array_elements(p_doc->'steps') s cross join lateral jsonb_array_elements(s.value->'blocks') x(block) where x.block->>'type'<>'text' and x.block->'required'='true'::jsonb loop
   v:=p_responses->(b->>'id');typ:=b->>'type';complete:=v is not null;
   if complete then
    if typ='multiple' then complete:=jsonb_array_length(v)>0;
    elsif typ='ordering' then complete:=jsonb_array_length(v)=jsonb_array_length(b->'options');
    elsif typ in ('open','completion') then complete:=length(btrim(regexp_replace(normalize(v#>>'{}',NFKC),'[[:space:]]+',' ','g')))>0;
    elsif typ='numeric' then
     complete:=btrim(v#>>'{}')~'^[+-]?([0-9]+([.,][0-9]+)?|[.,][0-9]+)$';
     if complete then numval:=replace(btrim(v#>>'{}'),',','.')::numeric;complete:=abs(numval)<=1000000000000;end if;
    elsif typ in ('matching','table-completion') then
     complete:=not exists(select 1 from jsonb_array_elements(case when typ='matching' then b->'pairs' else b->'rows' end) z where not v ? (z.value->>'id') or (typ='table-completion' and length(btrim(regexp_replace(normalize(v->>(z.value->>'id'),NFKC),'[[:space:]]+',' ','g')))=0));
    end if;
   end if;
   perform cri_homework_private.require(complete,'required-missing');
  end loop;
 end if;
end $$;

-- Separate draft completeness policy: empty fields are permitted, malformed values are not.
create function cri_homework_private.draft_accepted(p jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare l text;v jsonb;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object','invalid-accepted');
 foreach l in array array['it','en'] loop
  perform cri_homework_private.require(jsonb_typeof(p->l)='array','invalid-accepted');
  perform cri_homework_private.require(jsonb_array_length(p->l)<=30,'invalid-accepted');
  for v in select value from jsonb_array_elements(p->l) loop perform cri_homework_private.require(cri_homework_private.txt(v,500,false),'invalid-accepted');end loop;
 end loop;
 return jsonb_build_object('it',p->'it','en',p->'en');
end $$;
create function cri_homework_private.canonical_draft(p jsonb,p_course text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 s jsonb;b jsonb;o jsonb;r jsonb;v jsonb;pub jsonb;steps jsonb:='[]';blocks jsonb;opts jsonb;rows jsonb;
 ids text[]:='{}';module_ids text[]:='{}';option_ids text[];option_text text[];correct_ids text[];
 k text;typ text;n integer:=0;points integer:=0;normalized text;
begin
 perform cri_homework_private.require(jsonb_typeof(p)='object' and octet_length(p::text)<=1000000,'invalid-document');
 perform cri_homework_private.require(p->'schema'='1'::jsonb and cri_homework_private.safe_id(p->>'id') and p->>'courseId'=p_course,'invalid-course');
 perform cri_homework_private.require(cri_homework_private.txt(p->'title',200,false) and cri_homework_private.txt(p->'instructions',12000,false) and cri_homework_private.int_between(p->'minutes',0,600) and jsonb_typeof(p->'scored')='boolean','invalid-metadata');
 perform cri_homework_private.require(jsonb_typeof(p->'modules')='array','invalid-modules');
 perform cri_homework_private.require(jsonb_array_length(p->'modules')<=100,'invalid-modules');
 for v in select value from jsonb_array_elements(p->'modules') loop
  k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and cri_homework_private.safe_id(k) and not k=any(module_ids),'invalid-module');module_ids:=array_append(module_ids,k);
 end loop;
 perform cri_homework_private.require(jsonb_typeof(p->'steps')='array','invalid-steps');
 perform cri_homework_private.require(jsonb_array_length(p->'steps')<=50,'invalid-steps');
 for s in select value from jsonb_array_elements(p->'steps') loop
  k:=s->>'id';
  perform cri_homework_private.require(jsonb_typeof(s)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(s->'title',200,false) and jsonb_typeof(s->'blocks')='array','invalid-step');
  ids:=array_append(ids,k);blocks:='[]';
  perform cri_homework_private.require(jsonb_array_length(s->'blocks')<=100,'invalid-block-count');
  for b in select value from jsonb_array_elements(s->'blocks') loop
   k:=b->>'id';typ:=b->>'type';
   perform cri_homework_private.require(jsonb_typeof(b)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and typ in ('text','single','multiple','boolean','matching','ordering','completion','open','numeric','table-completion') and cri_homework_private.txt(b->'prompt',12000,false) and jsonb_typeof(b->'required')='boolean' and cri_homework_private.int_between(b->'points',0,100),'invalid-block');
   ids:=array_append(ids,k);
   pub:=jsonb_build_object('id',k,'type',typ,'prompt',b->'prompt','required',b->'required','points',b->'points');
   if typ='text' then perform cri_homework_private.require(b->'required'='false'::jsonb and b->'points'='0'::jsonb,'invalid-text');
   else n:=n+1;points:=points+(b->>'points')::integer;end if;
   if typ in ('single','multiple','boolean','matching','ordering') then
    perform cri_homework_private.require(jsonb_typeof(b->'options')='array','invalid-options');
    perform cri_homework_private.require(jsonb_array_length(b->'options')<=30,'invalid-options');
    option_ids:='{}';option_text:='{}';opts:='[]';
    for o in select value from jsonb_array_elements(b->'options') loop
     k:=o->>'id';normalized:=lower(normalize(btrim(o->>'text'),NFKC));
     perform cri_homework_private.require(jsonb_typeof(o)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(o->'text',1000,false),'invalid-option');
     ids:=array_append(ids,k);option_ids:=array_append(option_ids,k);option_text:=array_append(option_text,normalized);
     opts:=opts||jsonb_build_array(jsonb_build_object('id',k,'text',o->'text'));
    end loop;
    pub:=pub||jsonb_build_object('options',opts,'correct','[]'::jsonb);
    if typ='matching' then
     perform cri_homework_private.require(jsonb_typeof(b->'pairs')='array','invalid-pairs');
     perform cri_homework_private.require(jsonb_array_length(b->'pairs')<=30,'invalid-pairs');
     rows:='[]';
     for r in select value from jsonb_array_elements(b->'pairs') loop
      k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000,false) and (r->>'answer'='' or r->>'answer'=any(option_ids)),'invalid-pair');ids:=array_append(ids,k);
      rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt','answer',r->'answer'));
     end loop;
     pub:=pub||jsonb_build_object('pairs',rows);
    else
     perform cri_homework_private.require(jsonb_typeof(b->'correct')='array','invalid-key');
     correct_ids:='{}';
     for v in select value from jsonb_array_elements(b->'correct') loop
      k:=v#>>'{}';perform cri_homework_private.require(jsonb_typeof(v)='string' and k=any(option_ids) and not k=any(correct_ids),'invalid-key');correct_ids:=array_append(correct_ids,k);
     end loop;
     pub:=pub||jsonb_build_object('correct',b->'correct');
    end if;
   elsif typ='completion' then pub:=pub||jsonb_build_object('accepted',cri_homework_private.draft_accepted(b->'accepted'));
   elsif typ='open' then perform cri_homework_private.require(cri_homework_private.txt(b->'rubric',12000,false),'invalid-rubric');pub:=pub||jsonb_build_object('rubric',b->'rubric');
   elsif typ='numeric' then
    perform cri_homework_private.require(cri_homework_private.number_between(b->'expected',-1000000000000,1000000000000) and cri_homework_private.number_between(b->'tolerance',0,1000000000000) and cri_homework_private.txt(b->'unit',80,false),'invalid-numeric');
    pub:=pub||jsonb_build_object('unit',b->'unit','expected',b->'expected','tolerance',b->'tolerance');
   elsif typ='table-completion' then
    perform cri_homework_private.require(jsonb_typeof(b->'columns')='array' and jsonb_typeof(b->'rows')='array' and jsonb_typeof(b->'partialCredit')='boolean','invalid-table');
    perform cri_homework_private.require(jsonb_array_length(b->'columns')=2 and jsonb_array_length(b->'rows')<=20,'invalid-table');
    for v in select value from jsonb_array_elements(b->'columns') loop perform cri_homework_private.require(cri_homework_private.txt(v,120,false),'invalid-column');end loop;
    rows:='[]';
    for r in select value from jsonb_array_elements(b->'rows') loop
     k:=r->>'id';perform cri_homework_private.require(jsonb_typeof(r)='object' and cri_homework_private.safe_id(k) and not k=any(ids) and cri_homework_private.txt(r->'prompt',1000,false),'invalid-row');ids:=array_append(ids,k);
     rows:=rows||jsonb_build_array(jsonb_build_object('id',k,'prompt',r->'prompt','accepted',cri_homework_private.draft_accepted(r->'accepted')));
    end loop;
    pub:=pub||jsonb_build_object('columns',b->'columns','rows',rows,'partialCredit',b->'partialCredit');
   end if;
   blocks:=blocks||jsonb_build_array(pub);
  end loop;
  steps:=steps||jsonb_build_array(jsonb_build_object('id',s->'id','title',s->'title','blocks',blocks));
 end loop;
 return jsonb_build_object('schema',1,'id',p->'id','courseId',p->'courseId','title',p->'title','instructions',p->'instructions','modules',p->'modules','minutes',p->'minutes','scored',p->'scored','steps',steps);
end $$;

