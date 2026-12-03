import { test } from "node:test";
import assert from "node:assert/strict";
import { categorize, durationMonths, extentPct, isC, rateSek, regionOf, seniorityOf, workModeOf } from "../src/lib/classify.ts";

const cats = (title: string, description = "") => categorize({ title, description }).sort();

test("språk känns igen utan att blanda ihop Java/JavaScript och C/C++/C#", () => {
  assert.deepEqual(cats("Senior Javautvecklare", "Vi arbetar med Java 21 och Spring Boot."), ["dev", "java"]);
  assert.deepEqual(cats("Frontendutvecklare", "React och TypeScript, viss JavaScript."), ["dev", "js"]);
  assert.deepEqual(cats("Inbyggd mjukvaruutvecklare", "Utveckling i C och C++ för mikrokontroller i en RTOS-miljö."), ["c", "cpp", "dev", "embedded"]);
  assert.deepEqual(cats(".NET-utvecklare", "C# och ASP.NET Core"), ["csharp", "dev"]);
  assert.deepEqual(cats("Data Engineer", "Python, Databricks och Power BI. Erfarenhet av dataplattform."), ["data", "python"]);
  assert.equal(isC("Krav: C-körkort och god svenska"), false);
  assert.equal(isC("Bilaga C beskriver kraven"), false);
  assert.equal(isC("Erfarenhet av C, Python och Linux"), true);
  assert.equal(isC("Programmering i C"), true);
});

test("roller och områden", () => {
  assert.deepEqual(cats("Projektledare IT-infrastruktur"), ["ops", "pm"]);
  assert.deepEqual(cats("Testledare till myndighet"), ["testlead"]);
  assert.deepEqual(cats("Testautomatiserare", "Playwright och Cypress"), ["testauto"]);
  assert.deepEqual(cats("DevOps Engineer", "Kubernetes, Terraform och Azure"), ["devops"]);
  assert.deepEqual(cats("Business Analyst PLM", "Teamcenter"), ["ba", "plm"]);
  assert.deepEqual(cats("AI-ingenjör", "Vi bygger LLM-lösningar och maskininlärning."), ["ai"]);
  assert.deepEqual(cats("Scrum Master"), ["agile"]);
  // Ett enstaka omnämnande i beskrivningen räcker inte för roller och AI.
  assert.deepEqual(cats("Ekonom", "Du rapporterar till projektledaren. Vi använder AI i vardagen."), []);
  // PLM räcker med ett omnämnande.
  assert.deepEqual(cats("Business Analyst", "Fokus på PLM-system hos kunden."), ["ba", "plm"]);
});

test("region, arbetsform och senioritet", () => {
  assert.equal(regionOf({ location: "Solna" }), "Stockholm");
  assert.equal(regionOf({ location: "Stockholms län" }), "Stockholm");
  assert.equal(regionOf({ location: "Mölndal" }), "Göteborg");
  assert.equal(regionOf({ location: "Lund" }), "Skåne");
  assert.equal(regionOf({ location: "Finspång" }), "Östergötland");
  assert.equal(regionOf({ location: "Gällivare" }), "Övriga Sverige");
  assert.equal(regionOf({ location: "Remote" }), "Distans");
  assert.equal(regionOf({ location: "Oslo", country: "Norge" }), "Utomlands");
  assert.equal(regionOf({}), "Okänd");
  assert.equal(workModeOf({ workMode: "Hybrid · 50 % distans" }), "Hybrid");
  assert.equal(workModeOf({ workMode: "På plats" }), "På plats");
  assert.equal(workModeOf({ description: "Uppdraget sker helt på distans." }), "Distans");
  assert.equal(workModeOf({}), "Ej angivet");
  assert.equal(seniorityOf({ title: "Senior utvecklare" }), "Senior");
  assert.equal(seniorityOf({ title: "Juniorkonsult" }), "Junior");
  assert.equal(seniorityOf({ title: "Seniorkonsult inom test" }), "Senior");
  assert.equal(seniorityOf({ title: "Leadership coach" }), "Ej angivet");
  assert.equal(seniorityOf({ title: "Junior testare" }), "Junior");
  assert.equal(seniorityOf({ title: "Utvecklare", description: "Minst 10 års erfarenhet av Java." }), "Senior");
  assert.equal(seniorityOf({ title: "Utvecklare", description: "Minst 5 års erfarenhet krävs." }), "Medel");
});

test("timpris, längd och omfattning", () => {
  assert.equal(rateSek("676 kr/tim"), 676);
  assert.equal(rateSek("800–900 SEK/h"), 850);
  assert.equal(rateSek("1 100 kr/tim"), 1100);
  assert.equal(rateSek("95 EUR/h"), null);
  assert.equal(rateSek(undefined), null);
  assert.equal(durationMonths({ duration: "12 månader" }), 12);
  assert.equal(durationMonths({ duration: "3–6 månader" }), 4.5);
  assert.equal(durationMonths({ duration: "1 år" }), 12);
  assert.equal(durationMonths({ start: "2027-01-01", end: "2027-07-01" }), 5.9);
  assert.equal(durationMonths({}), null);
  assert.equal(extentPct("100 %"), 100);
  assert.equal(extentPct("20 tim/vecka"), 50);
  assert.equal(extentPct("Heltid"), 100);
  assert.equal(extentPct("Offentlig upphandling"), null);
});
