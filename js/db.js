import { BAYRAMPASA_SCHOOLS_CATALOG } from "./catalog.js";
import { TurkishText, generateUUID } from "./utils.js";

const DB_NAME = "BayrampasaSendikaDB";
const DB_VERSION = 1;
const STORE_SCHOOLS = "schools";
const STORE_MEMBERS = "members";
const STORE_META = "meta";
const SEEDED_META_KEY = "hasSeededBayrampasaSchools_v1";

function promisifyRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB işlem hatası"));
  });
}

function promisifyTransaction(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction hatası"));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction iptal edildi"));
  });
}

export class LocalDatabase {
  constructor() {
    this.db = null;
  }

  async open() {
    if (this.db) return this.db;

    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }

    this.db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SCHOOLS)) {
          db.createObjectStore(STORE_SCHOOLS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_MEMBERS)) {
          const memberStore = db.createObjectStore(STORE_MEMBERS, { keyPath: "id" });
          memberStore.createIndex("schoolId", "schoolId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Veritabanı açılamadı"));
    });

    return this.db;
  }

  async getMeta(key, defaultValue = null) {
    const db = await this.open();
    const tx = db.transaction(STORE_META, "readonly");
    const row = await promisifyRequest(tx.objectStore(STORE_META).get(key));
    return row ? row.value : defaultValue;
  }

  async setMeta(key, value) {
    const db = await this.open();
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({ key, value });
    await promisifyTransaction(tx);
  }

  async getAllSchools() {
    const db = await this.open();
    const tx = db.transaction(STORE_SCHOOLS, "readonly");
    return promisifyRequest(tx.objectStore(STORE_SCHOOLS).getAll());
  }

  async getAllMembers() {
    const db = await this.open();
    const tx = db.transaction(STORE_MEMBERS, "readonly");
    return promisifyRequest(tx.objectStore(STORE_MEMBERS).getAll());
  }

  async putSchool(school) {
    const db = await this.open();
    const tx = db.transaction(STORE_SCHOOLS, "readwrite");
    tx.objectStore(STORE_SCHOOLS).put(school);
    await promisifyTransaction(tx);
    return school;
  }

  async putSchoolsBulk(schools) {
    if (!schools.length) return;
    const db = await this.open();
    const tx = db.transaction(STORE_SCHOOLS, "readwrite");
    const store = tx.objectStore(STORE_SCHOOLS);
    for (const school of schools) {
      store.put(school);
    }
    await promisifyTransaction(tx);
  }

  /**
   * Okulu silerken bağlı üyeleri silmez, yalnızca schoolId alanını null yapar (.nullify).
   */
  async deleteSchool(schoolId) {
    const db = await this.open();
    const tx = db.transaction([STORE_SCHOOLS, STORE_MEMBERS], "readwrite");
    const memberStore = tx.objectStore(STORE_MEMBERS);
    const allMembers = await promisifyRequest(memberStore.getAll());
    const now = new Date().toISOString();

    for (const member of allMembers) {
      if (member.schoolId === schoolId) {
        memberStore.put({ ...member, schoolId: null, updatedAt: now });
      }
    }
    tx.objectStore(STORE_SCHOOLS).delete(schoolId);
    await promisifyTransaction(tx);
  }

  async putMember(member) {
    const db = await this.open();
    const tx = db.transaction(STORE_MEMBERS, "readwrite");
    tx.objectStore(STORE_MEMBERS).put(member);
    await promisifyTransaction(tx);
    return member;
  }

  async putMembersBulk(members) {
    if (!members.length) return;
    const db = await this.open();
    const tx = db.transaction(STORE_MEMBERS, "readwrite");
    const store = tx.objectStore(STORE_MEMBERS);
    for (const member of members) {
      store.put(member);
    }
    await promisifyTransaction(tx);
  }

  async deleteMember(memberId) {
    const db = await this.open();
    const tx = db.transaction(STORE_MEMBERS, "readwrite");
    tx.objectStore(STORE_MEMBERS).delete(memberId);
    await promisifyTransaction(tx);
  }

  async seedSchoolsIfNeeded() {
    const alreadySeeded = await this.getMeta(SEEDED_META_KEY, false);
    if (alreadySeeded) return 0;

    const existing = await this.getAllSchools();
    if (existing.length > 0) {
      await this.setMeta(SEEDED_META_KEY, true);
      return 0;
    }

    const now = new Date().toISOString();
    const records = BAYRAMPASA_SCHOOLS_CATALOG.map((entry) => ({
      id: generateUUID(),
      name: entry.name,
      schoolType: entry.schoolType,
      neighborhood: entry.neighborhood,
      address: "",
      phone: "",
      institutionCode: "",
      notes: "",
      createdAt: now,
      updatedAt: now
    }));

    await this.putSchoolsBulk(records);
    await this.setMeta(SEEDED_META_KEY, true);
    return records.length;
  }

  async restoreMissingSchools() {
    const existing = await this.getAllSchools();
    const existingNames = new Set(existing.map((s) => TurkishText.folded(s.name)));
    const now = new Date().toISOString();

    const missing = [];
    for (const entry of BAYRAMPASA_SCHOOLS_CATALOG) {
      if (!existingNames.has(TurkishText.folded(entry.name))) {
        missing.push({
          id: generateUUID(),
          name: entry.name,
          schoolType: entry.schoolType,
          neighborhood: entry.neighborhood,
          address: "",
          phone: "",
          institutionCode: "",
          notes: "",
          createdAt: now,
          updatedAt: now
        });
      }
    }

    if (missing.length > 0) {
      await this.putSchoolsBulk(missing);
    }
    await this.setMeta(SEEDED_META_KEY, true);
    return missing.length;
  }
}
