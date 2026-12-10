# Plan for teknisk oppgradering

Planen bygger på en teknisk gjennomgang 9. desember 2026. Prioriteringene gjelder
dataintegritet og vedlikeholdbarhet; ressursbruk og rekkefølge for de åpne tiltakene
må vurderes før gjennomføring.

## Kritisk

- [x] **Korriger tester for korrupte filer.** Testhjelperen fanger ikke lenger sin egen
  feilende assert. En regresjonstest kontrollerer at en gyldig fil ikke godtas som
  forventet korrupt input; de eksisterende korrupsjonstestene kjøres fortsatt.
- [x] **Håndter delvis I/O.** Filskriving gjentas til alle byte er skrevet; innsetting
  leser hele blokken som skal flyttes og feiler eksplisitt ved manglende fremdrift.
  Regresjonstester dekker korte lesinger og skrivinger samt strømmer som stopper.
  Feil under en operasjon kan fortsatt etterlate en delvis endret originalfil;
  sikker lagring er et eget tiltak nedenfor.
- [x] **Rett lagring av nye MPEG-4-tagger.** Lagring støtter filer uten `udta` og filer
  med flere `udta`-bokser uten Apple-tag. Tester dekker gjentatt lagring, eksisterende
  bokser, uendrede mediedata og justerte chunk-offsets. Størrelsesendringer kan også
  redusere størrelsen på en boks eller chunk-offset.

## Viktig

- [x] **Tryggere lagring:** `File.saveSafely` redigerer en lokal, midlertidig kopi
  og erstatter originalen etter vellykket lagring. Feilinjeksjon dekker kopiering,
  redigering, skriving og erstatning. README beskriver forutsetninger og begrensninger,
  inkludert samtidighet, metadata, diskplass, avbrudd og egendefinerte abstraksjoner.
- [x] **Robusthet for binære input:** sentral lesing og lat bildelesing validerer
  tilgjengelige byte før allokering. EBML, FLAC, MPEG-4, ASF, Xiph og RIFF har
  ytterligere kontroller av størrelser, tellere og foreldregrenser. EBML og MPEG-4
  begrenser nesting til 128 nivåer for å beskytte kallstakken. Regresjonstester dekker
  avkorting, ekstreme verdier og nesting. Deterministiske mutasjonstester kjøres for
  15 medieeksempler i tidsbegrensede prosesser. Ingen generell minne- eller kjøretidsgrense
  er lagt på biblioteket, siden den kunne avvise store, gyldige filer; README anbefaler
  prosessisolering for ikke-betrodde filer. Mutasjonstesten er begrenset, ikke en
  garanti mot alle korrupte input.
- [x] **Strengere TypeScript, første trinn:** `strictNullChecks` kontrolleres i CI
  for sentral fil-I/O og utvalgte EBML- og MPEG-4-parsere, med regresjonstest for
  kontrollen. Kontrollen bruker TypeScript 7s native compiler-API. Øvrige filer og
  initialisering av klassefelt er ennå ikke dekket;
  utvid kontrollen etter hvert som avhengighetene korrigeres. Offentlige typer som
  mangler `undefined`, skal vurderes som potensielt brytende og endres i en
  fremtidig major-versjon. Eksisterende kjøretidsatferd er bevart der det er mulig.
- [ ] **Bredere CI og pakketest:** test Linux og utvalgte støttede Node-versjoner i
  tillegg til Windows/Node 24. Installer `npm pack`-artefaktet i et rent prosjekt og
  kontroller import, typer og lesing av en mediefil.
- [ ] **Releaseprosess:** oppdater releaseguiden mot faktisk arbeidsflyt, automatiser
  hensiktsmessige versjons- og publiseringskontroller, og verifiser artefaktet før
  publisering. Avklar om pakkens repository- og feilsporingsadresser skal peke
  på oppstrømsprosjektet.

## Haster ikke

- [ ] **Ytelse:** mål kjøretid, minnebruk og blokkering av event loop for store filer
  før en eventuell ombygging. Vurder et separat asynkront API uten å bryte det
  synkrone API-et.
- [ ] **Offentlig API og dokumentasjon:** kartlegg intern implementasjon som er
  offentlig eksportert, og vurder opprydding ved en fremtidig major-versjon.
  Dokumenter ressurslivssyklus, formatbegrensninger og håndtering av korrupte filer.
- [ ] **Avhengigheter:** vurder oppgraderinger basert på støtte, kompatibilitet og
  faktiske sikkerhetsmeldinger, ikke bare tilgjengelig versjonsnummer.

## Anbefalt rekkefølge

De kritiske tiltakene, tryggere lagring og de planlagte robusthetstiltakene er gjennomført.
Prioriter CI/pakketest; utvid nullkontrollen og ta releaseprosessen trinnvis. Utvid
mutasjonstesting og parsergjennomgang løpende. Gjør ytelses- og API-endringer etter
målinger og kompatibilitetsvurdering.
