// Firestore rules tests (firestore.rules), run against the Firebase emulator: `npm test` in this folder.
// Accounts: admin, a governance member, a letters submitter, two approvers, a stand-in, and an outsider in the allowed list.
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where, serverTimestamp, arrayUnion, deleteField } from "firebase/firestore";

const P = "demo-nasaq";
let env;
const people = {
  admin: { role: "admin" },
  gov: { role: "member", sections: ["governance"] },
  sub: { role: "member", sections: ["hr"], perms: { submit: true } },
  ap1: { role: "member", sections: ["hr"] },
  ap2: { role: "member", sections: ["hr"] },
  sin: { role: "member", sections: ["hr"] },
  out: { role: "member", sections: ["tasks"] },
  fr1: { role: "member", sections: ["funds"] },
  fr2: { role: "member", sections: ["funds", "tasks"] },
  def: { role: "member" },
};
const mail = k => `${k}@x.com`;
const as = k => env.authenticatedContext(k, { email: mail(k), email_verified: true }).firestore();
const stages = [{ name: "مرحلة 1", emails: [mail("ap1")] }, { name: "مرحلة 2", emails: [mail("ap2")] }];

before(async () => {
  env = await initializeTestEnvironment({ projectId: P, firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [k, v] of Object.entries(people)) await setDoc(doc(db, "allowed", mail(k)), v);
    await setDoc(doc(db, "settings", "workflows"), { list: [{ id: "w1", name: "خطابات", stages }] });
    await setDoc(doc(db, "requests", "r1"), { type: "letter", status: "pending", stages, stageIndex: 0, wfIndex: 0, currentApprovers: [mail("ap1")], submittedBy: mail("sub"), involved: [mail("sub"), mail("ap1"), mail("ap2")], letter: { fields: { "الراتب": "9000" } } });
    await setDoc(doc(db, "requests", "rOld"), { type: "letter", status: "approved", stages, stageIndex: 1, wfIndex: 0, currentApprovers: [], submittedBy: mail("sub"), letter: {} });
    await setDoc(doc(db, "associations", "a1"), { name: "جمعية", iban: "SA0380000000608010167519" });
    await setDoc(doc(db, "associations", "a1", "private", "finance"), { iban: "SA0380000000608010167519", vatNo: "300000000000003" });
    await setDoc(doc(db, "meetings", "mHeld"), { assocId: "a1", status: "held", type: "اجتماع مجلس الإدارة", decisions: [], createdBy: mail("gov") });
    await setDoc(doc(db, "meetings", "mApp"), { assocId: "a1", status: "approved", type: "اجتماع مجلس الإدارة", decisions: [], items: [{ id: "i1", title: "بند", decisions: "قرار" }], createdBy: mail("gov") });
  });
});

/* ---------- requests (SEC-01) ---------- */
test("an outsider cannot read someone else's request", async () => { await assertFails(getDoc(doc(as("out"), "requests", "r1"))); });
test("the submitter, every stage's approver and the admin read the request", async () => {
  for (const k of ["sub", "ap1", "ap2", "admin"]) await assertSucceeds(getDoc(doc(as(k), "requests", "r1")));
});
test("a member cannot list every request; the filtered lists work", async () => {
  await assertFails(getDocs(collection(as("ap1"), "requests")));
  await assertSucceeds(getDocs(query(collection(as("ap1"), "requests"), where("involved", "array-contains", mail("ap1")))));
  await assertSucceeds(getDocs(query(collection(as("sub"), "requests"), where("submittedBy", "==", mail("sub")))));
  await assertFails(getDocs(query(collection(as("out"), "requests"), where("involved", "array-contains", mail("ap1")))));
});
test("the admin lists every request", async () => { await assertSucceeds(getDocs(collection(as("admin"), "requests"))); });
test("an old request without «involved» is read by its submitter and the admin only", async () => {
  await assertSucceeds(getDoc(doc(as("sub"), "requests", "rOld")));
  await assertFails(getDoc(doc(as("ap1"), "requests", "rOld")));
  await assertSucceeds(updateDoc(doc(as("admin"), "requests", "rOld"), { involved: [mail("sub"), mail("ap1"), mail("ap2")] }));
  await assertSucceeds(getDoc(doc(as("ap1"), "requests", "rOld")));
});
test("a new request must name its submitter among the involved", async () => {
  const base = { type: "letter", status: "pending", stages, stageIndex: 0, wfIndex: 0, currentApprovers: [mail("ap1")], submittedBy: mail("sub") };
  await assertFails(addDoc(collection(as("sub"), "requests"), base));
  await assertFails(addDoc(collection(as("sub"), "requests"), { ...base, involved: [mail("ap1")] }));
  await assertSucceeds(addDoc(collection(as("sub"), "requests"), { ...base, involved: [mail("sub"), mail("ap1"), mail("ap2")] }));
});
test("the approver moves the request on, but cannot drop anyone from «involved»", async () => {
  await assertFails(updateDoc(doc(as("ap1"), "requests", "r1"), { stageIndex: 1, currentApprovers: [mail("ap2")], involved: [mail("ap1")] }));
  await assertSucceeds(updateDoc(doc(as("ap1"), "requests", "r1"), { stageIndex: 1, currentApprovers: [mail("ap2")] }));
});
test("an approver adds the stand-in they named, and only that person", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "delegations", mail("ap2")), { to: mail("sin"), startMs: 0, endMs: 9e15 }));
  await assertFails(updateDoc(doc(as("ap2"), "requests", "r1"), { involved: arrayUnion(mail("out")) }));
  await assertFails(updateDoc(doc(as("out"), "requests", "r1"), { involved: arrayUnion(mail("sin")) }));
  await assertSucceeds(updateDoc(doc(as("ap2"), "requests", "r1"), { involved: arrayUnion(mail("sin")) }));
  await assertSucceeds(getDoc(doc(as("sin"), "requests", "r1")));
});

/* ---------- approved minutes (SEC-03) ---------- */
test("minutes not yet approved stay editable by the governance section", async () => {
  await assertSucceeds(updateDoc(doc(as("gov"), "meetings", "mHeld"), { place: "المقر" }));
});
test("approved minutes: a governance member cannot change them or remove them", async () => {
  await assertFails(updateDoc(doc(as("gov"), "meetings", "mApp"), { items: [] }));
  await assertFails(updateDoc(doc(as("gov"), "meetings", "mApp"), { status: "held" }));
  await assertFails(deleteDoc(doc(as("gov"), "meetings", "mApp")));
});
test("approved minutes: the signed copy and the decisions follow-up stay open", async () => {
  await assertSucceeds(updateDoc(doc(as("gov"), "meetings", "mApp"), { file: { url: "https://res.cloudinary.com/x/a.pdf", name: "a.pdf" }, updatedAt: "t", updatedBy: mail("gov") }));
  await assertSucceeds(updateDoc(doc(as("gov"), "meetings", "mApp"), { decisions: [{ id: "q1", text: "قرار", taskId: "t1" }] }));
});
test("the admin can change, unapprove and remove approved minutes", async () => {
  await assertSucceeds(updateDoc(doc(as("admin"), "meetings", "mApp"), { status: "held" }));
  await assertSucceeds(deleteDoc(doc(as("admin"), "meetings", "mApp")));
});

/* ---------- audit log (SEC-04) ---------- */
const entry = by => ({ by: mail(by), at: serverTimestamp(), action: "assoc.delete", col: "associations", docId: "a1", label: "جمعية", detail: "{}" });
test("anyone allowed adds their own entry with the server time", async () => { await assertSucceeds(addDoc(collection(as("gov"), "audit"), entry("gov"))); });
test("nobody writes an entry in someone else's name or with a made-up time", async () => {
  await assertFails(addDoc(collection(as("gov"), "audit"), entry("admin")));
  await assertFails(addDoc(collection(as("gov"), "audit"), { ...entry("gov"), at: "2020-01-01" }));
  await assertFails(addDoc(collection(as("gov"), "audit"), { ...entry("gov"), extra: 1 }));
});
test("entries cannot be edited or removed, even by the admin; only the admin reads them", async () => {
  const ref = await addDoc(collection(as("gov"), "audit"), entry("gov"));
  await assertFails(updateDoc(doc(as("admin"), "audit", ref.id), { label: "x" }));
  await assertFails(deleteDoc(doc(as("admin"), "audit", ref.id)));
  await assertFails(getDocs(collection(as("gov"), "audit")));
  await assertSucceeds(getDocs(collection(as("admin"), "audit")));
});

/* ---------- financial data of associations (SEC-02) ---------- */
test("the private financial record is read with the governance section only", async () => {
  await assertSucceeds(getDoc(doc(as("gov"), "associations", "a1", "private", "finance")));
  await assertSucceeds(getDoc(doc(as("admin"), "associations", "a1", "private", "finance")));
  await assertFails(getDoc(doc(as("out"), "associations", "a1", "private", "finance")));
});
test("only a valid Saudi IBAN is saved in the private record, and only under «finance»", async () => {
  await assertFails(setDoc(doc(as("gov"), "associations", "a1", "private", "finance"), { iban: "SA12" }));
  await assertFails(setDoc(doc(as("gov"), "associations", "a1", "private", "other"), { iban: "" }));
  await assertSucceeds(setDoc(doc(as("gov"), "associations", "a1", "private", "finance"), { iban: "SA0380000000608010167519", vatNo: "1" }));
  await assertFails(setDoc(doc(as("out"), "associations", "a1", "private", "finance"), { iban: "" }));
});

/* ---------- financial data, step 2: the main record holds none of it ---------- */
test("the main record of an association takes no financial values", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "associations", "a2"), { name: "جمعية ثانية", finMoved: true, fin: { iban: true } }));
  await assertFails(updateDoc(doc(as("gov"), "associations", "a2"), { iban: "SA0380000000608010167519" }));
  await assertFails(updateDoc(doc(as("gov"), "associations", "a2"), { vatNo: "300000000000003" }));
  await assertSucceeds(updateDoc(doc(as("gov"), "associations", "a2"), { city: "الرياض" }));
  await assertFails(setDoc(doc(as("gov"), "associations", "a3"), { name: "جديدة", bank: "بنك" }));
  await assertSucceeds(setDoc(doc(as("gov"), "associations", "a3"), { name: "جديدة" }));
});
test("an old main record with the values is saved only when the same write removes them", async () => {
  await assertFails(updateDoc(doc(as("gov"), "associations", "a1"), { finMoved: true }));
  await assertSucceeds(updateDoc(doc(as("gov"), "associations", "a1"), { finMoved: true, fin: { iban: true }, iban: deleteField() }));
});

/* ---------- archiving instead of deleting ---------- */
test("the governance section archives and restores an association, in its own name", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "associations", "a2"), { name: "جمعية ثانية" }));
  await assertFails(updateDoc(doc(as("gov"), "associations", "a2"), { archived: true, archivedAt: "t", archivedBy: mail("admin") }));
  await assertFails(updateDoc(doc(as("gov"), "associations", "a2"), { archived: "yes", archivedBy: mail("gov") }));
  await assertSucceeds(updateDoc(doc(as("gov"), "associations", "a2"), { archived: true, archivedAt: "t", archivedBy: mail("gov") }));
  await assertSucceeds(updateDoc(doc(as("gov"), "associations", "a2"), { notes: "ما زالت مؤرشفة" }));
  await assertSucceeds(updateDoc(doc(as("gov"), "associations", "a2"), { archived: false, archivedAt: deleteField(), archivedBy: deleteField() }));
  await assertFails(updateDoc(doc(as("out"), "associations", "a2"), { archived: true, archivedBy: mail("out") }));
});
test("only the admin removes an association, a document or minutes for good", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "assocDocs", "d1"), { assocId: "a1", title: "الترخيص", createdBy: mail("gov") }));
  await assertFails(deleteDoc(doc(as("gov"), "associations", "a1")));
  await assertFails(deleteDoc(doc(as("gov"), "assocDocs", "d1")));
  await assertFails(deleteDoc(doc(as("gov"), "meetings", "mHeld")));
  await assertSucceeds(updateDoc(doc(as("gov"), "assocDocs", "d1"), { archived: true, archivedAt: "t", archivedBy: mail("gov") }));
  await assertSucceeds(updateDoc(doc(as("gov"), "meetings", "mHeld"), { archived: true, archivedAt: "t", archivedBy: mail("gov") }));
  await assertSucceeds(deleteDoc(doc(as("admin"), "assocDocs", "d1")));
  await assertSucceeds(deleteDoc(doc(as("admin"), "meetings", "mHeld")));
  await assertSucceeds(deleteDoc(doc(as("admin"), "associations", "a1")));
});
test("approved minutes are archived by the admin only", async () => {
  await assertFails(updateDoc(doc(as("gov"), "meetings", "mApp"), { archived: true, archivedAt: "t", archivedBy: mail("gov") }));
  await assertSucceeds(updateDoc(doc(as("admin"), "meetings", "mApp"), { archived: true, archivedAt: "t", archivedBy: mail("admin") }));
});

/* ---------- unchanged behaviour ---------- */
test("personal life records stay private, even from the admin", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "lifeGoals", "g1"), { owner: mail("gov"), title: "هدف" }));
  await assertSucceeds(getDoc(doc(as("gov"), "lifeGoals", "g1")));
  await assertFails(getDoc(doc(as("admin"), "lifeGoals", "g1")));
});
test("someone not in the allowed list reads nothing", async () => {
  const stranger = env.authenticatedContext("zz", { email: "zz@x.com", email_verified: true }).firestore();
  await assertFails(getDoc(doc(stranger, "associations", "a1")));
  await assertFails(getDoc(doc(stranger, "requests", "r1")));
});

/* ---------- تنمية الموارد المالية ---------- */
const grant = (by, o = {}) => ({ no: "FR-2026-0001", project: "مشروع", status: "submitted", donorId: "d1", requested: 50000, approved: 0, payments: [], followups: [], history: [], files: [], archived: false, createdBy: mail(by), ...o });
test("only the admin and people given the funds section read support requests; members do not have it by default", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "fundGrants", "g1"), grant("fr1")));
  for (const k of ["fr1", "fr2", "admin"]) await assertSucceeds(getDoc(doc(as(k), "fundGrants", "g1")));
  for (const k of ["out", "gov", "def"]) await assertFails(getDoc(doc(as(k), "fundGrants", "g1")));
  await assertFails(getDocs(collection(as("def"), "fundDonors")));
  await assertSucceeds(getDocs(collection(as("fr1"), "fundDonors")));
});
test("a support request is created with its maker, a known status and amounts that are not negative", async () => {
  await assertSucceeds(setDoc(doc(as("fr1"), "fundGrants", "n1"), grant("fr1")));
  await assertFails(setDoc(doc(as("fr1"), "fundGrants", "n2"), grant("fr2")));
  await assertFails(setDoc(doc(as("fr1"), "fundGrants", "n3"), grant("fr1", { status: "maybe" })));
  await assertFails(setDoc(doc(as("fr1"), "fundGrants", "n4"), grant("fr1", { requested: -5 })));
  await assertFails(setDoc(doc(as("fr1"), "fundGrants", "n5"), grant("fr1", { project: "" })));
  await assertFails(setDoc(doc(as("out"), "fundGrants", "n6"), grant("out")));
});
test("the team updates a request but never its number or its maker; only the maker or the admin deletes it", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "fundGrants", "g1"), grant("fr1")));
  await assertSucceeds(updateDoc(doc(as("fr2"), "fundGrants", "g1"), { status: "accepted", approved: 40000 }));
  await assertFails(updateDoc(doc(as("fr2"), "fundGrants", "g1"), { no: "FR-2026-0999" }));
  await assertFails(updateDoc(doc(as("fr2"), "fundGrants", "g1"), { createdBy: mail("fr2") }));
  await assertFails(deleteDoc(doc(as("fr2"), "fundGrants", "g1")));
  await assertSucceeds(deleteDoc(doc(as("fr1"), "fundGrants", "g1")));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "fundGrants", "g2"), grant("fr1")));
  await assertSucceeds(deleteDoc(doc(as("admin"), "fundGrants", "g2")));
});
test("the request counter only moves forward", async () => {
  await assertSucceeds(setDoc(doc(as("fr1"), "fundMeta", "counter"), { year: 2026, last: 1 }));
  await assertSucceeds(setDoc(doc(as("fr1"), "fundMeta", "counter"), { year: 2026, last: 6 }));
  await assertFails(setDoc(doc(as("fr1"), "fundMeta", "counter"), { year: 2026, last: 6 }));
  await assertFails(setDoc(doc(as("fr1"), "fundMeta", "counter"), { year: 2026, last: 2 }));
  await assertSucceeds(setDoc(doc(as("fr1"), "fundMeta", "counter"), { year: 2027, last: 1 }));
  await assertFails(setDoc(doc(as("out"), "fundMeta", "counter"), { year: 2028, last: 1 }));
});
test("attachments inside the database are read by the section only, and stay small", async () => {
  await assertSucceeds(setDoc(doc(as("fr1"), "fundFiles", "f1"), { grantId: "g1", name: "iban.pdf", type: "application/pdf", size: 10, data: "QUJD", by: mail("fr1"), at: "t" }));
  await assertFails(setDoc(doc(as("fr1"), "fundFiles", "f2"), { grantId: "g1", name: "big.pdf", data: "A".repeat(960001), by: mail("fr1") }));
  await assertFails(getDoc(doc(as("out"), "fundFiles", "f1")));
  await assertFails(getDoc(doc(as("gov"), "fundFiles", "f1")));
  await assertSucceeds(getDoc(doc(as("fr2"), "fundFiles", "f1")));
  await assertFails(deleteDoc(doc(as("fr2"), "fundFiles", "f1")));
  await assertSucceeds(deleteDoc(doc(as("fr1"), "fundFiles", "f1")));
});
test("a financial target's id names its association, year and quarter", async () => {
  await assertSucceeds(setDoc(doc(as("fr1"), "fundTargets", "a1_2026_0"), { assocId: "a1", year: 2026, quarter: 0, amount: 500000, by: mail("fr1") }));
  await assertFails(setDoc(doc(as("fr1"), "fundTargets", "a1_2026_9"), { assocId: "a1", year: 2026, quarter: 0, amount: 500000, by: mail("fr1") }));
  await assertFails(setDoc(doc(as("fr1"), "fundTargets", "a1_2026_1"), { assocId: "a1", year: 2026, quarter: 1, amount: -1, by: mail("fr1") }));
  await assertFails(setDoc(doc(as("def"), "fundTargets", "a1_2026_2"), { assocId: "a1", year: 2026, quarter: 2, amount: 1, by: mail("def") }));
});
test("donors keep their maker and a name", async () => {
  await assertSucceeds(setDoc(doc(as("fr1"), "fundDonors", "d1"), { name: "مؤسسة مانحة", files: [], createdBy: mail("fr1") }));
  await assertFails(setDoc(doc(as("fr1"), "fundDonors", "d2"), { name: "", createdBy: mail("fr1") }));
  await assertSucceeds(updateDoc(doc(as("fr2"), "fundDonors", "d1"), { phone: "0500000000" }));
  await assertFails(updateDoc(doc(as("fr2"), "fundDonors", "d1"), { createdBy: mail("fr2") }));
});
