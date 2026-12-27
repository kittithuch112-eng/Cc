# School MedSafe — Medication & Symptom Guidance Draft

**Version:** 0.2-draft  
**Population:** Secondary-school students  
**Status:** Decision-support prototype only. Not approved for medication dispensing or autonomous dosing.

## Required student information

- Age in years and measured body weight in kg.
- Allergy status: confirmed none / known allergy / unknown.
- Allergy substance and reaction, when known.
- Chronic conditions and current medicines/products.
- Selected symptoms, symptom-specific answers, severity and warning signs.

## Decision rules implemented in the prototype

1. A selected emergency warning sign or severe symptom stops medication consideration and prompts immediate adult assistance / emergency referral.
2. Known or unknown allergy status blocks displaying medicine candidates. A known allergy requires staff review.
3. `other`, abdominal pain, menstrual pain and nausea/vomiting are routed to clinician/adult review rather than an automatic medicine suggestion.
4. Fever/headache displays a dengue/arboviral safety warning. Do not suggest NSAIDs (including ibuprofen and mefenamic acid) when dengue/acute arboviral disease is suspected.
5. Multiple symptoms are assessed together. Potential duplicate active ingredients and interacting medicines must be checked by the responsible professional before any medicine is approved.
6. Age and weight are collected and included in the assessment record, but no patient-specific dose or frequency is calculated or shown in this draft.
7. Medicine names shown are candidate items for professional review only, not recommendations to the student and not authorization to administer.

## Symptom groups and initial care guidance

| Symptom | Initial non-drug guidance | Medicine workflow |
|---|---|---|
| Fever / headache | Rest, fluids, temperature monitoring; screen dengue warning signs | Acetaminophen candidate only after staff review; no automatic dose |
| Menstrual pain | Rest, warm compress; refer for severe pain, fainting or unusual bleeding | Mefenamic acid is not auto-selected; professional review required |
| Abdominal pain | Assess location, severity and associated symptoms | No automatic medicine suggestion |
| Diarrhea | Oral fluids / ORS prepared exactly as product label directs | ORS availability and use to be verified; refer for blood, dehydration or inability to drink |
| Bloating | Observe triggers and associated symptoms | Simethicone candidate only after product/formulation verification and staff review |
| Wound | Adult-assisted cleaning, pressure for bleeding, clean dressing | First-aid supplies only; assess depth, contamination and bleeding |
| Allergy | Avoid trigger; assess airway and facial/tongue swelling | Antihistamine requires staff review due to sedation and contraindications |
| Nausea / vomiting | Small frequent sips; assess dehydration and abdominal symptoms | No automatic antiemetic; clinician review |
| Runny nose | Rest, fluids, appropriate saline product per label | No automatic antihistamine recommendation |
| Cough | Rest, fluids, avoid smoke; screen breathing difficulty/chest pain | No cough mixture until exact ingredients/formulation are verified |
| Muscle pain | Rest and avoid aggravating activity | Acetaminophen candidate only after staff review; check duplicate ingredients |
| Other | Adult / school health staff assessment | No automatic medicine suggestion |

## School stock items needing verification before any medicine rule is enabled

- Acetaminophen 500 mg products (TYLENOL / SARA): verify exact label, formulation, registration, expiry and stock.
- Ibuprofen 400 mg (COPROFEN): do not auto-select; avoid in suspected dengue/acute arboviral disease and review contraindications.
- Mefenamic acid 500 mg (PONSTAN): do not auto-select; avoid in suspected dengue/acute arboviral disease and review contraindications.
- Chlorpheniramine 4 mg (C.P.M.): verify exact active ingredient and label; consider sedation.
- Dimenhydrinate 50 mg (DENIM): verify exact label; consider sedation and indication.
- Simethicone 80 mg (AIR-X): verify product label and formulation.
- Belcid Forte, Mybacin products, cough mixtures and all liquids/combination products: exact active ingredients and strengths must be checked from the actual packaging before inclusion.
- ORS is not confirmed in the provided stock list; procure/verify separately if the school intends to use it.

## Not yet implemented / required before production

- Pharmacist/physician-approved protocols for each symptom and medicine.
- Product-level formulary: exact Thai FDA registration, dosage form, concentration, label, contraindications, age/weight limits, max daily dose, interval, duration, interactions, duplicate ingredients, and stop/referral criteria.
- Allergy cross-check by active ingredient and class.
- Staff review/approval workflow and audit trail.
- Reliable persistent rate limiting and secure storage/access controls.
- Clinical validation with test cases and sign-off by the school's responsible healthcare professional.

## Sources used for the safety warning

- WHO, *Recommendations for patients with non-severe, suspected or confirmed, arboviral diseases*: https://www.ncbi.nlm.nih.gov/books/NBK616306/
- WHO, *Dengue and severe dengue*: https://www.who.int/news-room/fact-sheets/detail/dengue-and-severe-dengue
- CDC, *Clinical Care of Dengue*: https://www.cdc.gov/dengue/hcp/clinical-care/index.html

WHO recommends against NSAIDs in acute suspected or confirmed arboviral disease. The current prototype therefore blocks automated NSAID selection in the fever/dengue-risk pathway. This document is a software design draft, not a clinical protocol.
