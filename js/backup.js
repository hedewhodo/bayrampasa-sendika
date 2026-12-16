import { TurkishText, formatDateTR, fullNameOf, generateUUID } from "./utils.js";

/**
 * Swift uygulaması (`BackupService.BackupPayload` v1) ile uyumlu JSON yedek nesnesi üretir.
 */
export function buildBackupPayload({
  schools = [],
  members = [],
  unionName = "Bayrampaşa Sendika",
  districtRepresentative = ""
}) {
  const schoolsById = new Map(schools.map((s) => [s.id, s]));

  const sortedSchools = [...schools].sort((a, b) => TurkishText.compare(a.name, b.name));
  const sortedMembers = [...members].sort((a, b) => TurkishText.compare(fullNameOf(a), fullNameOf(b)));

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    unionName,
    districtRepresentative,
    schools: sortedSchools.map((s) => ({
      id: s.id,
      name: s.name || "",
      schoolTypeRaw: s.schoolType || s.schoolTypeRaw || "Diğer Kurum",
      neighborhood: s.neighborhood || "",
      address: s.address || "",
      phone: s.phone || "",
      institutionCode: s.institutionCode || "",
      notes: s.notes || "",
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: s.updatedAt || new Date().toISOString()
    })),
    members: sortedMembers.map((m) => {
      const linkedSchool = m.schoolId ? schoolsById.get(m.schoolId) : null;
      return {
        id: m.id,
        firstName: m.firstName || "",
        lastName: m.lastName || "",
        membershipNumber: m.membershipNumber || "",
        branch: m.branch || "",
        schoolId: m.schoolId || null,
        schoolName: linkedSchool?.name || null,
        schoolRole: m.schoolRole || "Öğretmen",
        additionalDuties: m.additionalDuties || "",
        unionRole: m.unionRole || "Üye",
        phone: m.phone || "",
        secondaryPhone: m.secondaryPhone || "",
        email: m.email || "",
        address: m.address || "",
        notes: m.notes || "",
        isActive: m.isActive !== false,
        approvalStatus: resolveApprovalStatus(m),
        membershipDate: m.membershipDate || null,
        createdAt: m.createdAt || new Date().toISOString(),
        updatedAt: m.updatedAt || new Date().toISOString()
      };
    })
  };
}

/**
 * JSON yedeğini mevcut verilerle tekilleştirerek birleştirir.
 */
export function mergeBackupData({ existingSchools = [], existingMembers = [], payload }) {
  if (!payload || !Array.isArray(payload.schools) || !Array.isArray(payload.members)) {
    throw new Error("Geçersiz yedek dosyası biçimi.");
  }

  const schoolsById = new Map(existingSchools.map((s) => [s.id, { ...s }]));
  const schoolsByName = new Map();
  for (const s of schoolsById.values()) {
    const key = TurkishText.folded(s.name);
    if (key && !schoolsByName.has(key)) {
      schoolsByName.set(key, s);
    }
  }

  let schoolsAdded = 0;
  let schoolsUpdated = 0;
  const schoolsToPut = [];

  for (const dto of payload.schools) {
    const foldedName = TurkishText.folded(dto.name);
    const existing = schoolsById.get(dto.id) || (foldedName ? schoolsByName.get(foldedName) : null);
    const now = new Date().toISOString();

    if (existing) {
      const updated = {
        ...existing,
        name: dto.name ?? existing.name,
        schoolType: dto.schoolTypeRaw || dto.schoolType || existing.schoolType || "Diğer Kurum",
        neighborhood: dto.neighborhood ?? existing.neighborhood ?? "",
        address: dto.address ?? existing.address ?? "",
        phone: dto.phone ?? existing.phone ?? "",
        institutionCode: dto.institutionCode ?? existing.institutionCode ?? "",
        notes: dto.notes ?? existing.notes ?? "",
        updatedAt: dto.updatedAt || now
      };
      schoolsById.set(dto.id, updated);
      schoolsById.set(updated.id, updated);
      if (foldedName) schoolsByName.set(foldedName, updated);
      schoolsToPut.push(updated);
      schoolsUpdated += 1;
    } else {
      const created = {
        id: dto.id || generateUUID(),
        name: dto.name || "",
        schoolType: dto.schoolTypeRaw || dto.schoolType || "Diğer Kurum",
        neighborhood: dto.neighborhood || "",
        address: dto.address || "",
        phone: dto.phone || "",
        institutionCode: dto.institutionCode || "",
        notes: dto.notes || "",
        createdAt: dto.createdAt || now,
        updatedAt: dto.updatedAt || now
      };
      schoolsById.set(created.id, created);
      if (foldedName) schoolsByName.set(foldedName, created);
      schoolsToPut.push(created);
      schoolsAdded += 1;
    }
  }

  const membersById = new Map(existingMembers.map((m) => [m.id, { ...m }]));
  let membersAdded = 0;
  let membersUpdated = 0;
  const membersToPut = [];

  for (const dto of payload.members) {
    let resolvedSchoolId = null;
    if (dto.schoolId && schoolsById.has(dto.schoolId)) {
      resolvedSchoolId = schoolsById.get(dto.schoolId).id;
    } else if (dto.schoolName) {
      const match = schoolsByName.get(TurkishText.folded(dto.schoolName));
      if (match) resolvedSchoolId = match.id;
    }

    const existing = membersById.get(dto.id);
    const now = new Date().toISOString();

    const resolvedStatus = resolveApprovalStatus(dto);

    const record = {
      id: existing?.id || dto.id || generateUUID(),
      firstName: dto.firstName || "",
      lastName: dto.lastName || "",
      membershipNumber: dto.membershipNumber || "",
      branch: dto.branch || "",
      schoolId: resolvedSchoolId,
      schoolRole: dto.schoolRole || "Öğretmen",
      additionalDuties: dto.additionalDuties || "",
      unionRole: dto.unionRole || "Üye",
      phone: dto.phone || "",
      secondaryPhone: dto.secondaryPhone || "",
      email: dto.email || "",
      address: dto.address || "",
      notes: dto.notes || "",
      isActive: resolvedStatus !== "Üyelikten Çekilme" && dto.isActive !== false,
      approvalStatus: resolvedStatus,
      membershipDate: dto.membershipDate || null,
      createdAt: existing?.createdAt || dto.createdAt || now,
      updatedAt: dto.updatedAt || now
    };

    membersToPut.push(record);
    if (existing) {
      membersUpdated += 1;
    } else {
      membersAdded += 1;
    }
  }

  return {
    schoolsToPut,
    membersToPut,
    summary: {
      schoolsAdded,
      schoolsUpdated,
      membersAdded,
      membersUpdated
    }
  };
}

export function resolveApprovalStatus(member) {
  const raw = String(member?.approvalStatus || "").trim();
  if (raw === "Aktif" || raw === "Onaysız" || raw === "Üyelikten Çekilme") {
    return raw;
  }
  return member?.isActive === false ? "Üyelikten Çekilme" : "Aktif";
}

function csvEscape(field) {
  const str = String(field ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Excel ve Apple Numbers uyumlu UTF-8 BOM + CSV metni üretir.
 */
export function buildMembersCSV({ members = [], schoolsById = new Map() }) {
  const headers = [
    "Ad",
    "Soyad",
    "Üye No",
    "Onay Durumu",
    "Durum",
    "Okul",
    "Okul Türü",
    "Okul Görevi",
    "Branş",
    "Ek Görevler",
    "Sendika Görevi",
    "Telefon",
    "İkinci Telefon",
    "E-posta",
    "Adres",
    "Üyelik Tarihi",
    "Notlar"
  ];

  const sorted = [...members].sort((a, b) => TurkishText.compare(fullNameOf(a), fullNameOf(b)));
  const lines = [headers.map(csvEscape).join(",")];

  for (const m of sorted) {
    const school = m.schoolId ? schoolsById.get(m.schoolId) : null;
    const status = resolveApprovalStatus(m);
    const row = [
      m.firstName || "",
      m.lastName || "",
      m.membershipNumber || "",
      status,
      m.isActive !== false ? "Aktif" : "Pasif",
      school?.name || "",
      school?.schoolType || "",
      m.schoolRole || "",
      m.branch || "",
      m.additionalDuties || "",
      m.unionRole || "",
      m.phone || "",
      m.secondaryPhone || "",
      m.email || "",
      m.address || "",
      formatDateTR(m.membershipDate),
      m.notes || ""
    ];
    lines.push(row.map(csvEscape).join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}
