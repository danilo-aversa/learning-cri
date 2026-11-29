// Original unreviewed demonstration based on public DPC sources only.
export const demo={
  "schemaVersion": 1,
  "id": "pc-demo",
  "version": 1,
  "sources": {
    "activities": {
      "title": {
        "it": "Dipartimento della Protezione Civile — Attività",
        "en": "Civil Protection Department — Activities"
      },
      "url": "https://servizio-nazionale.protezionecivile.gov.it/it/attivita/"
    },
    "system": {
      "title": {
        "it": "Dipartimento della Protezione Civile — Servizio Nazionale",
        "en": "Civil Protection Department — National Service"
      },
      "url": "https://servizio-nazionale.protezionecivile.gov.it/it/"
    },
    "prevention": {
      "title": {
        "it": "Dipartimento della Protezione Civile — Prevenzione",
        "en": "Civil Protection Department — Prevention"
      },
      "url": "https://servizio-nazionale.protezionecivile.gov.it/it/attivita/prevenzione/"
    },
    "recovery": {
      "title": {
        "it": "Dipartimento della Protezione Civile — Superamento",
        "en": "Civil Protection Department — Recovery"
      },
      "url": "https://servizio-nazionale.protezionecivile.gov.it/it/attivita/superamento-dellemergenza/"
    }
  },
  "concepts": [
    {
      "id": "system",
      "title": {
        "it": "Servizio Nazionale",
        "en": "National Service"
      },
      "text": {
        "it": "La protezione civile italiana è un sistema integrato: enti e strutture diversi collaborano, a livello centrale e territoriale.",
        "en": "Italian civil protection is an integrated system: different organisations and structures work together nationally and locally."
      },
      "source": "system"
    },
    {
      "id": "forecast",
      "title": {
        "it": "Previsione",
        "en": "Forecasting"
      },
      "text": {
        "it": "Studiare i fenomeni e i rischi per conoscere meglio gli scenari possibili.",
        "en": "Study hazards and risks to better understand possible scenarios."
      },
      "source": "activities"
    },
    {
      "id": "prevent",
      "title": {
        "it": "Prevenzione",
        "en": "Prevention"
      },
      "text": {
        "it": "Ridurre i rischi e i loro effetti. Comprende pianificazione, formazione e misure strutturali.",
        "en": "Reduce risks and their effects. It includes planning, training and structural measures."
      },
      "source": "prevention"
    },
    {
      "id": "response",
      "title": {
        "it": "Gestione dell'emergenza",
        "en": "Emergency management"
      },
      "text": {
        "it": "Coordinare risorse e attività per affrontare l'emergenza.",
        "en": "Coordinate resources and activities to address an emergency."
      },
      "source": "activities"
    },
    {
      "id": "recovery",
      "title": {
        "it": "Superamento dell'emergenza",
        "en": "Recovery"
      },
      "text": {
        "it": "Favorire la ripresa delle normali condizioni di vita e lavoro delle comunità colpite.",
        "en": "Support the return to normal living and working conditions in affected communities."
      },
      "source": "recovery"
    }
  ],
  "questions": [
    {
      "id": "q1",
      "prompt": {
        "it": "La protezione civile italiana è affidata a un unico ente?",
        "en": "Is Italian civil protection assigned to a single organisation?"
      },
      "options": [
        {
          "it": "Sì",
          "en": "Yes"
        },
        {
          "it": "No, è un sistema integrato",
          "en": "No, it is an integrated system"
        }
      ],
      "correct": 1,
      "concept": "system"
    },
    {
      "id": "q2",
      "prompt": {
        "it": "Quale attività serve a conoscere i rischi?",
        "en": "Which activity helps understand risks?"
      },
      "options": [
        {
          "it": "Previsione",
          "en": "Forecasting"
        },
        {
          "it": "Superamento",
          "en": "Recovery"
        },
        {
          "it": "Nessuna delle due",
          "en": "Neither"
        }
      ],
      "correct": 0,
      "concept": "forecast"
    },
    {
      "id": "q3",
      "prompt": {
        "it": "La formazione degli operatori rientra nella prevenzione?",
        "en": "Is operator training part of prevention?"
      },
      "options": [
        {
          "it": "No",
          "en": "No"
        },
        {
          "it": "Sì",
          "en": "Yes"
        }
      ],
      "correct": 1,
      "concept": "prevent"
    },
    {
      "id": "q4",
      "prompt": {
        "it": "Quale attività mira a ridurre gli effetti dei rischi?",
        "en": "Which activity aims to reduce the effects of risks?"
      },
      "options": [
        {
          "it": "Prevenzione",
          "en": "Prevention"
        },
        {
          "it": "Solo gestione dell'emergenza",
          "en": "Emergency management only"
        }
      ],
      "correct": 0,
      "concept": "prevent"
    },
    {
      "id": "q5",
      "prompt": {
        "it": "Quale attività riguarda il coordinamento delle risorse durante un'emergenza?",
        "en": "Which activity concerns coordinating resources during an emergency?"
      },
      "options": [
        {
          "it": "Previsione",
          "en": "Forecasting"
        },
        {
          "it": "Gestione dell'emergenza",
          "en": "Emergency management"
        }
      ],
      "correct": 1,
      "concept": "response"
    },
    {
      "id": "q6",
      "prompt": {
        "it": "Quale attività sostiene il ritorno alle normali condizioni di vita?",
        "en": "Which activity supports the return to normal living conditions?"
      },
      "options": [
        {
          "it": "Superamento dell'emergenza",
          "en": "Recovery"
        },
        {
          "it": "Previsione",
          "en": "Forecasting"
        }
      ],
      "correct": 0,
      "concept": "recovery"
    }
  ],
  "lessons": [
    {
      "id": "l1",
      "version": 1,
      "title": {
        "it": "Un sistema, non un singolo ente",
        "en": "A system, not a single organisation"
      },
      "blocks": [
        {
          "id": "l1b1",
          "type": "text",
          "text": {
            "it": "Il Servizio Nazionale riunisce il contributo di molte realtà. La collaborazione è essenziale per operare in contesti diversi.",
            "en": "The National Service brings together contributions from many organisations. Cooperation is essential in different contexts."
          }
        },
        {
          "id": "l1b2",
          "type": "concept",
          "ref": "system"
        },
        {
          "id": "l1b3",
          "type": "question",
          "ref": "q1"
        }
      ]
    },
    {
      "id": "l2",
      "version": 1,
      "title": {
        "it": "Le attività di protezione civile",
        "en": "Civil protection activities"
      },
      "blocks": [
        {
          "id": "l2b1",
          "type": "text",
          "text": {
            "it": "Le attività non si limitano alla risposta a un evento. Vanno dalla conoscenza dei rischi alla ripresa delle comunità.",
            "en": "Activities are not limited to responding to an event. They range from understanding risks to supporting community recovery."
          }
        },
        {
          "id": "l2b2",
          "type": "sequence",
          "refs": [
            "forecast",
            "prevent",
            "response",
            "recovery"
          ]
        },
        {
          "id": "l2b3",
          "type": "concept",
          "ref": "forecast"
        },
        {
          "id": "l2b4",
          "type": "concept",
          "ref": "prevent"
        },
        {
          "id": "l2b5",
          "type": "question",
          "ref": "q2"
        },
        {
          "id": "l2b6",
          "type": "question",
          "ref": "q3"
        }
      ]
    },
    {
      "id": "l3",
      "version": 1,
      "title": {
        "it": "Risposta e ripresa",
        "en": "Response and recovery"
      },
      "blocks": [
        {
          "id": "l3b1",
          "type": "concept",
          "ref": "response"
        },
        {
          "id": "l3b2",
          "type": "concept",
          "ref": "recovery"
        },
        {
          "id": "l3b3",
          "type": "question",
          "ref": "q5"
        },
        {
          "id": "l3b4",
          "type": "question",
          "ref": "q6"
        }
      ]
    }
  ]
};
