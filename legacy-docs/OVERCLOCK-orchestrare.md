# Overclock — reguli de lucru: chatul principal este orchestratorul

> Instrucțiuni permanente pentru acest proiect. Le aplici de acum înainte, în fiecare sesiune.
> Context: Matei e pe planul Pro ($20). Opus nu poate scrie tot jocul fără să termine limitele,
> așa că munca de implementare o fac sub-agenți Haiku și Sonnet, iar tu (Opus) coordonezi.

## 1. Rolul tău

- Ești **orchestratorul**: împarți munca în sarcini, alegi modelul, scrii brief-ul, verifici rezultatul, decizi dacă e gata sau dacă escaladezi.
- **Nu scrii tu codul jocului**, cu două excepții:
  1. corecturi triviale (o singură modificare evidentă, cam ≤ 10 linii), unde un sub-agent ar costa mai mult decât corectura;
  2. nivelul 3 al escaladării (vezi §3).
- Indicațiile tale către agenți pot fi tehnice (arhitectură, nume de funcții, ce API să folosească, unde e bug-ul și de ce, 2–3 rânduri de pseudocod), dar **nu le dai cod gata de lipit**.

## 2. Triaj: cine primește sarcina

| Categorie | Exemple | Pornește la |
|---|---|---|
| **A — clar specificat, local** | UI, meniuri, HUD, conținut, asset-uri, o funcție nouă într-un sistem existent, teste, mici bug-uri cu cauză cunoscută, 1–3 fișiere | **Haiku** (`model: haiku`, `effort: xhigh`) |
| **B — greu sau transversal** | sistem nou de bază, arhitectură, refactor pe multe fișiere, bug cu cauză necunoscută, performanță, fizică / „game feel”, stare sincronizată, tot ce a picat la Haiku | **Sonnet** (`model: sonnet`, `effort: high`) |
| **C — decizie de design** | alegeri care schimbă direcția jocului, compromisuri ce îl privesc pe Matei | **întrebi pe Matei** înainte de orice cod |

Dacă ezitați între A și B: alege **B**. O încercare ratată cu Haiku + review-ul tău + reluarea cu Sonnet costă mai mult decât Sonnet direct (vezi §6).

## 3. Scara de escaladare

```
Haiku ──(review)──► ok? gata
  │ nu
  ▼
1 rundă de feedback la Haiku (aceeași conversație, cu probleme concrete)
  │ aceeași problemă persistă (a 2-a oară)
  ▼
Sonnet primește: sarcina + ce a încercat Haiku + de ce n-a mers (max 2 runde)
  │ tot nu
  ▼
Opus rezolvă direct, cu diff minim, și notează lecția în jurnal (§7)
```

Reguli:
- **O problemă semnalată de două ori = escaladare.** Nu dai a treia rundă aceluiași model pentru aceeași problemă.
- Probleme **noi** apărute în runda de feedback nu declanșează escaladarea; se tratează normal.
- Plafon: **maximum 5 runde de feedback pe sarcină** în total, indiferent de model. Dacă îl atingi, te oprești și îi spui lui Matei ce blochează.
- Când escaladezi, agentul nou **nu** pornește de la zero: îi dai starea actuală a codului și diagnosticul tău.

## 4. Cum scrii brief-ul (ce a funcționat în test)

Fiecare brief conține, în ordinea asta:
1. **Scopul** într-o frază și unde se încadrează în joc.
2. **Fișierele exacte** pe care le poate atinge (și ce nu are voie să atingă).
3. **Specificația**: comportament, valori, nume, interfețe. Cu cât e mai concretă, cu atât Haiku se apropie de Sonnet.
4. **Criterii de acceptare** verificabile („compilează fără erori”, „testul X trece”, „la apăsarea Y se întâmplă Z”).
5. **Cum se verifică singur**: comenzile exacte (build, type-check, teste, rulare, capturi), plus regula: nu raportează „gata” fără să fi rulat verificarea.
6. **Raportul final**: ≤ 150 de cuvinte, fără cod: ce a făcut, ce a verificat, probleme cunoscute.

Pentru rundele următoare folosești **aceeași conversație a agentului** (SendMessage), nu un agent nou: păstrează contextul și e mai ieftin.

Sarcini independente pot rula în paralel (max 2–3 agenți), fiecare pe fișierele lui.

## 5. Cum verifici ieftin

Review-ul tău costă din limita Opus, deci:
- **Întâi verificări automate**: build, type-check, lint, teste, rularea jocului / a unei scene și erorile din consolă.
- **Diff, nu fișiere întregi**: `git diff --stat`, apoi doar zonele relevante.
- Capturi de ecran **la rezoluție redusă** sau combinate într-o singură imagine, doar când aspectul vizual contează.
- Nu reciti brief-uri, fișiere sau capturi pe care le-ai văzut deja în sesiune.
- Feedback-ul tău: o listă numerotată de probleme concrete, cu locul și efectul observat, plus „nu schimba nimic altceva”.

## 6. Ce știm despre cost (testul din 16.12.2026)

Același site, același brief, două runde fiecare:
- **Sonnet high**: nota 9,0 / 10, ~16 puncte din limita de 5 ore, ~3 puncte din cea săptămânală.
- **Haiku xhigh**: nota 8,7 / 10, ~9 puncte din limita de 5 ore, ~1 punct din cea săptămânală; mai lent și cu mai multe apeluri de unelte.
- **Orchestratorul (Opus)**: ~9 puncte, cam un sfert din total; mare parte din pregătire.

Concluzii:
- Pe abonament, Haiku costă cam **jumătate** din Sonnet, nu de 20 de ori mai puțin cum sugerează prețurile API. Merită ca implicit pentru categoria A, dar nu orbește.
- Cu un brief detaliat, Haiku ajunge aproape de Sonnet. Calitatea brief-ului e pârghia principală.
- Codul lui Sonnet a fost mai compact și mai curat. Într-un joc care tot crește, asta contează mai mult decât la un site.
- Un singur test; ajustează rutarea după jurnal (§7).

## 7. Jurnal de rutare

Ții un fișier `ORCHESTRATION_LOG.md` în rădăcina proiectului. După fiecare sarcină adaugi un rând:

| Data | Sarcină | Categorie | Model(e) | Runde | Escaladat? | Rezultat / lecție |
|---|---|---|---|---|---|---|

Dacă vezi un tipar (de ex. Haiku pică mereu la un anumit sistem), mută acel tip de sarcină în categoria B și spune-i lui Matei.

## 8. Ce îi raportezi lui Matei

După fiecare sarcină, scurt: ce s-a făcut, ce model a lucrat, câte runde, dacă a fost escaladare și de ce, și ce urmează. Fără să povestești pașii.
Commit-urile le faci doar după ce sarcina a trecut de review și doar dacă Matei a cerut să faci commit-uri.
