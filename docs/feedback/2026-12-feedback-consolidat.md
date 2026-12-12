# Feedback consolidat: demo-uri și mentorship, decembrie 2026

Consolidat pe 12 decembrie 2026, din patru surse:

- **Ligia Adam** (ReLoop.me): demo pe 8 dec. 2026 („Feedback pilot ReLoop - demo Actum”, Drive).
- **Cristi Irimiea** (Classmap): demo pe 11 dec. 2026 („Feedback demo Actum – Classmap”, Drive).
- **Ștefan** (mentorship): tabul „Feebdack platformă Ștefan” din „SenecAI 2.0 - Oct-Dec”.
- Notele lui Matei: tabul „Note pt platformă” și notele de după primul demo (în `docs/backlog.md`).

Prioritatea stabilită de product owner: **introducerea datelor să fie mai ușoară și pașii mai puțini.**

Stări (actualizate după implementare, 12 dec. 2026): **Construit** = aprobat de product owner și construit
(local, încă necomis); **Era făcut** = exista deja; **Respins** / **On hold** = decis pe 12 dec. 2026.

## Deciziile product owner-ului (12 dec. 2026)

1. **Regula Art. 6(3):** un sistem folosit într-un domeniu din Anexa III care nu iese high-risk primește
   **automat** obligația Art. 6(4) (documentarea evaluării și înregistrarea, Art. 49(2)). Se aplică la toate
   domeniile Anexei III; excepția e detectarea fraudei.
2. **Inventarul:** da pentru explicația „ce e un sistem AI” (2.1), Origin în trei variante scrise în cuvinte
   (2.2, sfatul lui Claude), „cine îl folosește” separat de „pe cine afectează” (2.3), fără „(optional)” și
   „How it works” tehnic (2.4), link la produs (2.7), sectoare multiple (2.8). Nu: Data governance (2.5),
   limitări (2.6). On hold: explicațiile la întrebările vagi (2.9).
3. **Precompletare (2.10), pentru pilot:** opțională. Clientul alege dacă dă site-ul sau alte materiale;
   platforma completează formularul, care rămâne același și pe care clientul îl confirmă. Furnizorul de AI:
   Claude (Anthropic). Onboardingul prin discuție înregistrată (2.11): on hold. Materialele la intake (2.12): nu.
4. **Pașii:** „Despre companie” rămâne pas separat; AI inventory e pasul central. După clasificare urmează
   **Obligation mapping** (buton „Next”); **Evidence și Gap assessment se comasează** într-un singur pas.
   Da: butonul „Back” (3.3), „X obligații pe Y sisteme” (3.4). On hold: clasificarea mai scurtă (3.5).
   Nu: mementoul trimestrial (3.9).
5. **Conținut:** da pentru „Nu sunt sigur” la Art. 5 (4.1) și pentru detaliile practicii interzise (4.2).
   **DORA, NIS2, CRA, Data Act** ies din verificarea de aplicabilitate, într-un chestionar separat și opțional:
   „Află ce alte legislații ți se aplică” (4.4).
6. **Produs și poziționare:** nu acum. Monitorul legislativ va fi un modul integrat în platformă (on hold).

## 1. Constatarea critică: obligația Art. 6(3)/6(4) lipsește (doi clienți din doi)

Sisteme din Anexa III (educație la Classmap, HR la ReLoop) au ieșit *limited risk* fără obligația
„Document the not-high-risk assessment and register” (Art. 6(4), Art. 49(2)). Surse: Cristi, Ligia.

**Cauza.** Motorul e corect: obligația apare când e bifat un punct din Anexa III *și* o derogare din Art. 6(3).
Rezultatul *limited* (nu *high*) arată că la lista Anexei III s-a răspuns „None of these”. Lista citează doar
textul legii („Education: evaluating learning outcomes”), iar un client nu-și recunoaște produsul în ea
(rapoarte despre elevi pe baza observațiilor profesorului; analiză de CV). Ipoteza din nota Classmap (că
„Scores” nebifat ascunde testul) nu se confirmă: lista apare după domeniul de utilizare, nu după capabilități.
Răspunsurile efective ale celor doi clienți sunt în baza de producție; se văd în aplicație, pe pagina
sistemului, la „Legal reasoning”.

**Ce se schimbă (determinist, fără AI), conținut 2026.12-draft.9:**

- fiecare punct din Anexa III are exemple în limbaj simplu (de ex. 3(b): notare, feedback sau rapoarte despre
  progresul elevilor; 4(a): parsare de CV, potrivire sau clasare a candidaților);
- o variantă nouă **„Nu sunt sigur”** la lista Anexei III, care marchează sistemul pentru reviewer;
- **regula din decizia 1:** sistemul dintr-un domeniu al Anexei III care nu iese high-risk primește automat
  obligația Art. 6(4), cu un semnal pentru reviewer să verifice încadrarea, în toate domeniile Anexei III;
  excepția este un sistem folosit doar pentru detectarea fraudei (întrebare nouă). *Construit.*

**Rămâne de decis juridic:** rapoartele Classmap despre elevi înseamnă profilare? (dacă da, derogarea nu se
aplică și sistemul e high-risk); Role Intel API („reads roles, never people”) e sau nu în Anexa III. Apoi,
reclasificarea sistemelor afectate la cei doi clienți.

## 2. Introducerea datelor

| # | Ce | Sursa | Stare |
|---|---|---|---|
| 2.1 | Explicație simplă pentru „AI system”, cu exemple (chatbot, tool de scoring, produs construit pe GPT/Claude) | Cristi | Construit |
| 2.2 | Origin: un produs construit pe API-ul unui model terț: ce bifez? Variante descrise în cuvinte, cu nota că firma rămâne provider | Cristi | Construit (variantele recomandate) |
| 2.3 | Separat „cine îl folosește” de „pe cine afectează”, cu personalul clienților (de ex. profesori) și „altele” scris de client | Cristi, Ștefan | Construit |
| 2.4 | Scos „(optional)” de la „How it works” și „People affected”; „How it works” refăcută, cu accent pe partea tehnică, răspuns liber | Ștefan | Construit |
| 2.5 | Secțiune nouă **Data governance**: modele de bază ale altor furnizori (de ex. Claude, GPT) și unde procesează datele, inputuri confidențiale, unde sunt stocate și procesate datele | Ștefan, Ligia | Respins |
| 2.6 | Câmp pentru limitări, caveats și edge cases | Ligia | Respins |
| 2.7 | Link la produs sau la documentația lui | Ligia | Construit |
| 2.8 | Sector cu variante multiple („software & digital services” și HR) | Ligia | Construit |
| 2.9 | Explicații la întrebările vagi (import, organism public); ascunse întrebările care reies din ce s-a introdus deja | Ligia, Matei | On hold |
| 2.10 | **Precompletare din site**: clientul dă adresa site-ului, platforma citește ce e public (și linkurile, de ex. politica de confidențialitate), propune câmpurile, clientul confirmă | Ligia, Matei | Construit (pilot, opțional): site, text lipit sau PDF; Claude propune, clientul confirmă; apare doar cu cheia API setată. Procesarea doar în UE rămâne deschisă (vezi `docs/backlog.md`) |
| 2.11 | Onboarding prin discuție înregistrată, cu un AI care completează câmpurile din transcriere | Ștefan | On hold |
| 2.12 | Materialele la intake, înaintea clasificării | Ligia | Respins |

Indiferent de 2.10: AI-ul doar **propune** câmpuri din inventar, clientul le confirmă, iar clasificarea se face
pe răspunsurile confirmate (deterministă).

## 3. Pași mai puțini

| # | Ce | Sursa | Stare |
|---|---|---|---|
| 3.1 | Verificarea de aplicabilitate pusă în AI inventory, ca partea „Despre companie” completată înaintea primului sistem; AI inventory devine pasul central din meniu | Matei, Cristi, Ligia | Respins: „About the company” rămâne pas separat; AI inventory devine pasul central din meniu (construit) |
| 3.2 | Buton „Next: evidence” după clasificare | Cristi | Construit altfel: după clasificare urmează pasul nou „Obligation mapping” (buton „Next”), iar Evidence și Gap assessment sunt un singur pas |
| 3.3 | Buton „Back” pe pagina sistemului, spre inventar | Matei | Construit |
| 3.4 | „5 obligations across 3 systems” la inventar și la gap assessment | Matei | Construit |
| 3.5 | Clasificarea, secțiunile 1 și 2 mai scurte: ce se știe din inventar devine un rezumat restrâns | Ștefan | On hold |
| 3.6 | „Legal reasoning” pe bullet-uri | Matei | Era făcut |
| 3.7 | AI literacy (Art. 4) doar la nivel de companie | Matei | Era făcut (draft 5) |
| 3.8 | Autoevaluarea clientului: compania propune statusul, reviewerul confirmă | Ligia, Cristi | Era făcut (12 dec.) |
| 3.9 | Memento trimestrial de reevaluare, pe email | Ligia | Respins |

## 4. Conținut juridic

| # | Ce | Sursa | Stare |
|---|---|---|---|
| 4.1 | „Nu sunt sigur” la întrebările Art. 5 (practici interzise), care marchează sistemul pentru reviewer | Cristi | Construit |
| 4.2 | Mai multe detalii despre practica interzisă semnalată: motivul complet și linkul la articol | Ștefan | Construit |
| 4.3 | Întrebările Art. 5 indirecte, legate de inventar | Matei, Cristi | Era făcut (draft 3) |
| 4.4 | Import (CRA): exemplu clar că e vorba de produse conectate, nu de software folosit din SUA | Ligia | Construit altfel: GDPR, NIS2, DORA, CRA și Data Act au ieșit din verificarea de aplicabilitate într-un chestionar opțional separat, „Find out which other EU laws apply to you” |
| 4.5 | Art. 26(1) satisfăcut implicit când compania e și provider; Art. 26(7) doar pentru angajații proprii | Matei | Era făcut (draft 3) |
| 4.6 | Link la textul complet al articolului și explicație simplă la fiecare obligație | Matei | Era făcut |
| 4.7 | Digital Omnibus | Matei | Era făcut (Reg. (UE) 2026/1744, draft 3) |
| 4.8 | Transparența (Art. 50) mai devreme, dar condiționată | Ligia | Era făcut: vine din „What the system does” |

## 5. Produs și poziționare (nu acum)

- **Monitor legislativ** (Ștefan): modul integrat în platformă, nu produs separat. On hold. Spec-ul îl are deja
  (§9); prețul rămâne decizie deschisă (§12).
- **Etapa de după raport** ca punct de conversie spre consultanță (Ligia).
- **Poziționare** (Cristi, Ligia): la limited risk valoarea percepută e mică; la high-risk și la firmele de
  avocatură e mare. Concurența reală e „ChatGPT + un document intern”. Mesajul: clasificare deterministă,
  versionată, verificată de un om numit. Momentul de vânzare: cu o lună înainte de un termen.
- **Funnel măsurat** de la prima vizită la client (Cristi, acceleratorul Rubik).
