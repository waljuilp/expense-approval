# Test Manager Cockpit

Käynnistä projektin juuresta paikallinen HTTP-palvelin:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Avaa <http://127.0.0.1:8000/cockpit.html>. Päivitä tiedot sivun painikkeella.
Palvelin tarvitaan paikallisten tiedostojen ja hakemistoluetteloiden lukemiseen;
sivu ei toimi suoraan `file://`-osoitteesta. Käynnistä palvelin vain
luotetussa ympäristössä ja pysäytä se käytön jälkeen.

## Tietolähteet ja rajaukset

- Sivun lataus lukee `requirements/REQ-*.md`-vaatimukset sekä niitä vastaavien
  `test-results/REQ-*-test-report.md`-raporttien Traceability-taulukot.
  Muunmuotoisista raporteista kriteerikohtaisia tuloksia ei päätellä.
- Robot Frameworkin `.github/test-reports/<ajotunnus>/<selain>/output.xml`
  -tiedostot luetaan jokaiselle ajo- ja selainyhdistelmälle. Puuttuva tai
  virheellinen XML on tuntematon, ei läpäisty. Selainkohtaiset suoritukset
  lasketaan erikseen.
- Yksikkötestit ajetaan Node.js 24:llä komennolla
  `node tests/run-unit-tests.mjs`. Ajo tallentaa erilliseen hakemistoon
  `.github/test-reports/unit/<ajotunnus>/` JUnit-raportin, lokin ja metatiedot.
  Cockpit näyttää jokaisen paikallisen ajon tulokset, testitapaukset,
  liiketoimintalogiikan rivien ja haarojen kattavuuden sekä commitin ja
  työpuun tilan ajon alussa. Ajoja ei ylikirjoiteta. GitHub Actions säilyttää raportit
  ajon artefaktina; CI:n artefakti on ladattava paikalliseen
  `.github/test-reports/unit/`-hakemistoon, jotta paikallinen cockpit näkee sen.
  Muuttuneen työpuun tulosta ei saa tulkita pelkän commitin tulokseksi.
  Keskeneräinen, puuttuva tai virheellinen raportti ei ole läpäisty.
  Komento löytää `tests/`-hakemiston `.test.mjs`-päätteiset testit myös
  alihakemistoista.
- Selain hakee GitHubin julkisesta APIsta repositorion
  `waljuilp/expense-approval` avoimet `bug`-tunnisteiset issuet. Avoimet
  tunnisteettomat bugit eivät näy laskurissa. API-rajoitukset, verkkovirheet
  tai yksityinen repositorio voivat estää haun; tällöin määrä on tuntematon.
  Sivulla ei käsitellä GitHub-tunnuksia. Vakavuus tunnistetaan vain
  `critical`, `high`, `medium`, `low` tai `severity: <vakavuus>` -tunnisteesta.
- REQ-001:n julkaisupohjan versio ja yksiselitteisesti vahvistettu päätös sekä
  `quality/REQ-001-quality-gate.md`-raportin erikseen ilmoitettu päätös luetaan
  niiden ollessa saatavilla. Päättämättömät pohjat eivät ole hyväksyntöjä.
- Testiraportin DEFECT-001 on erillinen havainto; sen nykyistä GitHub-tilaa ei
  päätellä eikä sitä lasketa GitHub-issueksi.

Julkaisun vaatimusrajausta, bugien julkaisukohtaista rajausta ja näytön
commit-yhteyttä ei ole määritelty koneellisesti. Siksi löydetyt vaatimukset,
raportoidut tulokset ja GitHub-bugit ovat ehdokasaineistoa ja julkaisukypsyys
pysyy **estynyt**. Näkymä ei tee julkaisupäätöstä. Varmennettu
julkaisukohtainen laskenta ja kattavuus edellyttävät näiden tietojen
mallintamista; niitä ei päätellä pelkkien kansioiden tai ajotunnusten perusteella.

Jäljitettävyys on testiin linkitettyjen kriteerien osuus löydetyistä
kriteereistä. Suoritetuiksi lasketaan raportin PASS- ja FAIL-kriteerit,
hyväksytyiksi PASS-kriteerit. Kaikki osuudet kuvaavat löydettyä aineistoa,
eivät vahvistettua julkaisua. Käyttöliittymäkomponenttien kattavuus on
tuntematon ilman erillistä komponentti–testi-jäljitettävyyttä.

Testaa sovelluksen liiketoimintalogiikka ja cockpit projektin juuresta:

```sh
node tests/run-unit-tests.mjs
```

Kattavuus kohdistuu `expense-logic.js`-tiedostoon; nykyiset 90 % rivien ja
85 % haarojen tavoitetasot ovat ehdotuksia, eivät automaattisia
hyväksymisrajoja. Selain- ja käyttöliittymäkattavuutta ei sisällytetä niihin.
Esimiehen henkilöllisyyden varmentamista ei ole toteutettu, eikä
yksikkötestaus osoita sen toimivan.
