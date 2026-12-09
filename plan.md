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

- [ ] **Tryggere lagring:** undersøk et eksplisitt alternativ med midlertidig fil og
  erstatning der filsystemet støtter det. Definer begrensninger for diskplass,
  rettigheter, avbrudd og egendefinerte filabstraksjoner. Test feilinjeksjon og at
  originalen bevares når garantien gjelder.
- [ ] **Robusthet for binære input:** gjennomgå størrelser, offset, nesting og
  allokeringer. Utvid testene med avkortede filer, ekstreme verdier og fuzzing.
  Definer ressursgrenser og forventede feil uten å avvise gyldige filer vilkårlig.
- [ ] **Strengere TypeScript:** innfør strengere nullkontroll trinnvis, først for
  sentral I/O og parsere. Planlegg endringer i offentlige typer etter semantisk
  versjonering, og behold eksisterende atferd der dette er mulig.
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

De kritiske tiltakene er gjennomført i denne endringen. Prioriter deretter tryggere
lagring, parserrobusthet og CI/pakketest; ta strengere typer og releaseprosessen
trinnvis. Gjør ytelses- og API-endringer etter målinger og kompatibilitetsvurdering.
