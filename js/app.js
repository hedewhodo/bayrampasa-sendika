import {
  APPROVAL_STATUSES,
  BAYRAMPASA_NEIGHBORHOODS,
  BAYRAMPASA_SCHOOLS_CATALOG,
  SCHOOL_ROLE_PRESETS,
  SCHOOL_TYPES,
  UNION_ROLE_PRESETS
} from "./catalog.js";
import { LocalDatabase } from "./db.js";
import { buildBackupPayload, buildMembersCSV, mergeBackupData, resolveApprovalStatus } from "./backup.js";
import { normalizePickedContacts, parseVCard } from "./vcard.js";
import {
  PhoneUtilities,
  TurkishText,
  escapeHTML,
  formatDateTR,
  fullNameOf,
  generateUUID,
  isUnionOfficerRole,
  isWorkplaceRepRole
} from "./utils.js";

const db = new LocalDatabase();

const state = {
  tab: "dashboard",
  schools: [],
  members: [],
  unionName: "Bayrampaşa Sendika",
  districtRepresentative: "",
  installBannerDismissed: false,

  memberSearch: "",
  memberStatusFilter: "all",
  memberSchoolFilter: "",
  memberUnionRoleFilter: "",
  memberSort: "name",

  schoolSearch: "",
  schoolTypeFilter: "",
  onlySchoolsWithMembers: false,

  // Form geçici durumu
  activeMemberFormDraft: null,
  schoolPickerOnSelect: null,
  vcfMode: "batch", // "batch" | "singleFill"
  pendingImportContacts: []
};

const els = {
  pageTitle: document.getElementById("page-title"),
  pageSubtitle: document.getElementById("page-subtitle"),
  topActions: document.getElementById("top-actions"),
  main: document.getElementById("main-content"),
  tabButtons: Array.from(document.querySelectorAll(".tab-btn")),
  memberDetailDialog: document.getElementById("member-detail-dialog"),
  memberFormDialog: document.getElementById("member-form-dialog"),
  schoolPickerDialog: document.getElementById("school-picker-dialog"),
  schoolDetailDialog: document.getElementById("school-detail-dialog"),
  schoolFormDialog: document.getElementById("school-form-dialog"),
  contactsDialog: document.getElementById("contacts-dialog"),
  vcfFileInput: document.getElementById("vcf-file-input"),
  jsonImportInput: document.getElementById("json-import-input"),
  toast: document.getElementById("toast")
};

let toastTimer = null;

const allDialogs = [
  els.memberDetailDialog,
  els.memberFormDialog,
  els.schoolPickerDialog,
  els.schoolDetailDialog,
  els.schoolFormDialog,
  els.contactsDialog
];

function syncModalScrollLock() {
  const anyOpen = allDialogs.some((d) => d?.open);
  document.documentElement.classList.toggle("modal-open", anyOpen);
  document.body.classList.toggle("modal-open", anyOpen);
}

function openSheet(dialog) {
  if (!dialog) return;
  if (!dialog.open) {
    dialog.showModal();
  }
  dialog.querySelector(".sheet-body")?.scrollTo(0, 0);
  syncModalScrollLock();
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove("show");
  }, 2400);
}

function schoolsMap() {
  return new Map(state.schools.map((s) => [s.id, s]));
}

function isContactPickerSupported() {
  return typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window;
}

function isRunningStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator.standalone === true
  );
}

async function reloadData() {
  const [schools, members, unionName, districtRep, dismissed] = await Promise.all([
    db.getAllSchools(),
    db.getAllMembers(),
    db.getMeta("unionName", "Bayrampaşa Sendika"),
    db.getMeta("districtRepresentative", ""),
    db.getMeta("installBannerDismissed", false)
  ]);

  state.schools = schools.sort((a, b) => TurkishText.compare(a.name, b.name));
  state.members = members;
  state.unionName = unionName || "Bayrampaşa Sendika";
  state.districtRepresentative = districtRep || "";
  state.installBannerDismissed = Boolean(dismissed);
}

function setTab(tab) {
  state.tab = tab;
  for (const btn of els.tabButtons) {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  }
  render();
}

function render() {
  const sMap = schoolsMap();

  if (state.tab === "dashboard") {
    els.pageTitle.textContent = state.unionName || "Bayrampaşa Sendika";
    els.pageSubtitle.textContent = state.districtRepresentative
      ? `İlçe Temsilcisi: ${state.districtRepresentative}`
      : "Bayrampaşa İlçe Temsilciliği";
    els.topActions.innerHTML = "";
    renderDashboard(sMap);
  } else if (state.tab === "members") {
    els.pageTitle.textContent = "Üyeler";
    els.pageSubtitle.textContent = `${state.members.length} kayıtlı üye`;
    els.topActions.innerHTML = `
      <button type="button" class="btn btn-sm btn-secondary" id="top-import-contacts">Rehber</button>
      <button type="button" class="icon-btn" id="top-add-member" aria-label="Üye Ekle">+</button>
    `;
    document.getElementById("top-import-contacts").onclick = () => startBatchContactsImport();
    document.getElementById("top-add-member").onclick = () => openMemberForm(null, null);
    renderMembers(sMap);
  } else if (state.tab === "schools") {
    els.pageTitle.textContent = "Okullar";
    els.pageSubtitle.textContent = `${state.schools.length} Bayrampaşa okulu`;
    els.topActions.innerHTML = `
      <button type="button" class="icon-btn" id="top-add-school" aria-label="Okul Ekle">+</button>
    `;
    document.getElementById("top-add-school").onclick = () => openSchoolForm(null);
    renderSchools();
  } else {
    els.pageTitle.textContent = "Ayarlar";
    els.pageSubtitle.textContent = "Yedekleme, Rehber ve Katalog";
    els.topActions.innerHTML = "";
    renderSettings();
  }
}

/* =========================== DASHBOARD =========================== */
function renderDashboard(sMap) {
  const aktifCount = state.members.filter((m) => resolveApprovalStatus(m) === "Aktif").length;
  const onaysizCount = state.members.filter((m) => resolveApprovalStatus(m) === "Onaysız").length;
  const cekilmeCount = state.members.filter((m) => resolveApprovalStatus(m) === "Üyelikten Çekilme").length;

  const memberCountsBySchool = new Map();
  const repsBySchool = new Map();
  for (const m of state.members) {
    if (!m.schoolId) continue;
    memberCountsBySchool.set(m.schoolId, (memberCountsBySchool.get(m.schoolId) || 0) + 1);
    if (isWorkplaceRepRole(m.unionRole)) {
      const list = repsBySchool.get(m.schoolId) || [];
      list.push(m);
      repsBySchool.set(m.schoolId, list);
    }
  }

  const schoolsWithMembersCount = memberCountsBySchool.size;
  const officers = state.members
    .filter((m) => m.isActive !== false && isUnionOfficerRole(m.unionRole))
    .sort((a, b) => TurkishText.compare(fullNameOf(a), fullNameOf(b)));

  const schoolsWithoutRepCount = state.schools.filter(
    (s) => (memberCountsBySchool.get(s.id) || 0) > 0 && !(repsBySchool.get(s.id)?.length > 0)
  ).length;

  const typeDist = SCHOOL_TYPES.map((type) => {
    const matching = state.schools.filter((s) => s.schoolType === type);
    const totalMembers = matching.reduce((acc, s) => acc + (memberCountsBySchool.get(s.id) || 0), 0);
    return { type, schoolCount: matching.length, memberCount: totalMembers };
  }).filter((item) => item.schoolCount > 0);

  let html = "";

  if (!isRunningStandalone() && !state.installBannerDismissed) {
    html += `
      <div class="install-banner">
        <h3>iPhone Ana Ekrana Ekle</h3>
        <p>Bu uygulamayı iPhone 11'de gerçek uygulama gibi ve internetsiz kullanmak için alttaki <strong>Paylaş</strong> simgesine dokunup <strong>"Ana Ekrana Ekle"</strong> seçin.</p>
        <div>
          <button type="button" class="btn btn-sm btn-neutral" id="dismiss-install-banner">Anladım</button>
        </div>
      </div>
    `;
  }

  html += `
    <div class="action-grid">
      <button type="button" class="btn btn-primary" id="dash-add-member">+ Yeni Üye</button>
      <button type="button" class="btn btn-secondary" id="dash-import-contacts">Rehberden Al</button>
      <button type="button" class="btn btn-neutral" id="dash-add-school">+ Yeni Okul</button>
    </div>
    ${
      state.members.length === 0
        ? `<button type="button" class="btn btn-secondary btn-block" id="dash-import-json">📂 Hazır Üye Listesi Yükle (.json)</button>`
        : ""
    }

    <div class="metrics-grid">
      <button type="button" class="metric-card" data-jump="members">
        <div class="metric-top">
          <span>👥</span>
          <span class="metric-value">${state.members.length}</span>
        </div>
        <div class="metric-label">Toplam Üye</div>
        <div class="metric-sub">${aktifCount} aktif • ${onaysizCount} onaysız${
    cekilmeCount > 0 ? ` • ${cekilmeCount} çekilme` : ""
  }</div>
      </button>

      <button type="button" class="metric-card" data-jump="schools">
        <div class="metric-top">
          <span>🏫</span>
          <span class="metric-value">${state.schools.length}</span>
        </div>
        <div class="metric-label">Kayıtlı Okul</div>
        <div class="metric-sub">${schoolsWithMembersCount} okulda üye var</div>
      </button>

      <button type="button" class="metric-card" id="dash-card-onaysiz">
        <div class="metric-top">
          <span>⏳</span>
          <span class="metric-value">${onaysizCount}</span>
        </div>
        <div class="metric-label">Onaysız Üyeler</div>
        <div class="metric-sub">Onay bekleyen kayıtlar</div>
      </button>

      <div class="metric-card">
        <div class="metric-top">
          <span>⭐️</span>
          <span class="metric-value">${officers.length}</span>
        </div>
        <div class="metric-label">Sendika Görevlisi</div>
        <div class="metric-sub">${schoolsWithoutRepCount} okul temsilcisiz</div>
      </div>
    </div>
  `;

  if (officers.length > 0) {
    html += `
      <div class="section-header">
        <h2 class="section-title">Sendika Görevlileri</h2>
        <button type="button" class="text-btn" id="dash-see-officers">Tümünü Gör</button>
      </div>
      <div class="card">
        ${officers
          .slice(0, 8)
          .map((m) => {
            const schoolName = sMap.get(m.schoolId)?.name || "Okul atanmamış";
            return `
              <button type="button" class="list-row" data-member-id="${escapeHTML(m.id)}">
                <div class="avatar">${escapeHTML(TurkishText.initials(m.firstName, m.lastName))}</div>
                <div class="row-main">
                  <div class="row-title">${escapeHTML(fullNameOf(m))}</div>
                  <div class="row-sub">${escapeHTML(schoolName)}</div>
                </div>
                <span class="badge badge-accent">${escapeHTML(m.unionRole)}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  html += `
    <div class="section-header">
      <h2 class="section-title">Okul Türlerine Göre Dağılım</h2>
    </div>
    <div class="card">
      ${typeDist
        .map(
          (item) => `
          <div class="kv-row">
            <div>
              <div style="font-weight:600">${escapeHTML(item.type)}</div>
              <div style="font-size:12px;color:var(--text-secondary)">${item.schoolCount} okul/kurum</div>
            </div>
            <div style="font-weight:700">${item.memberCount} üye</div>
          </div>
        `
        )
        .join("")}
    </div>
  `;

  els.main.innerHTML = html;

  document.getElementById("dismiss-install-banner")?.addEventListener("click", async () => {
    state.installBannerDismissed = true;
    await db.setMeta("installBannerDismissed", true);
    render();
  });
  document.getElementById("dash-add-member").onclick = () => openMemberForm(null, null);
  document.getElementById("dash-import-contacts").onclick = () => startBatchContactsImport();
  document.getElementById("dash-add-school").onclick = () => openSchoolForm(null);
  document.getElementById("dash-import-json")?.addEventListener("click", () => {
    els.jsonImportInput.value = "";
    els.jsonImportInput.click();
  });
  document.getElementById("dash-card-onaysiz")?.addEventListener("click", () => {
    state.memberStatusFilter = "onaysiz";
    setTab("members");
  });
  document.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => setTab(el.dataset.jump));
  });
  document.getElementById("dash-see-officers")?.addEventListener("click", () => {
    state.memberStatusFilter = "officers";
    setTab("members");
  });
  els.main.querySelectorAll("[data-member-id]").forEach((row) => {
    row.addEventListener("click", () => openMemberDetail(row.dataset.memberId));
  });
}

/* =========================== MEMBERS =========================== */
function renderMembers(sMap) {
  if (state.members.length === 0) {
    els.main.innerHTML = `
      <div class="empty-state">
        <div style="font-size:40px">👥</div>
        <h3>Henüz Üye Yok</h3>
        <p>Üyeleri tek tek ekleyebilir, iPhone rehberinizden alabilir veya hazır üye listesi (.json) dosyasını yükleyebilirsiniz.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:6px">
          <button type="button" class="btn btn-primary" id="empty-import-json">📂 Hazır Üye Listesi Yükle (.json)</button>
          <button type="button" class="btn btn-secondary" id="empty-add-member">+ İlk Üyeyi Ekle</button>
          <button type="button" class="btn btn-neutral" id="empty-import-contacts">Rehberden Al</button>
        </div>
      </div>
    `;
    document.getElementById("empty-import-json").onclick = () => {
      els.jsonImportInput.value = "";
      els.jsonImportInput.click();
    };
    document.getElementById("empty-add-member").onclick = () => openMemberForm(null, null);
    document.getElementById("empty-import-contacts").onclick = () => startBatchContactsImport();
    return;
  }

  const unionRoles = Array.from(
    new Set(state.members.map((m) => String(m.unionRole || "").trim()).filter(Boolean))
  ).sort((a, b) => TurkishText.compare(a, b));

  const schoolsWithMembers = state.schools.filter((s) =>
    state.members.some((m) => m.schoolId === s.id)
  );

  const filtered = state.members
    .filter((m) => {
      const status = resolveApprovalStatus(m);
      if (state.memberStatusFilter === "active" && status !== "Aktif") return false;
      if (state.memberStatusFilter === "onaysiz" && status !== "Onaysız") return false;
      if (state.memberStatusFilter === "passive" && status !== "Üyelikten Çekilme" && m.isActive !== false) {
        return false;
      }
      if (state.memberStatusFilter === "officers" && !isUnionOfficerRole(m.unionRole)) return false;
      if (state.memberSchoolFilter && m.schoolId !== state.memberSchoolFilter) return false;
      if (
        state.memberUnionRoleFilter &&
        TurkishText.folded(m.unionRole) !== TurkishText.folded(state.memberUnionRoleFilter)
      ) {
        return false;
      }

      const schoolName = sMap.get(m.schoolId)?.name || "";
      return TurkishText.matches(state.memberSearch, [
        fullNameOf(m),
        schoolName,
        m.schoolRole,
        m.branch,
        m.unionRole,
        m.additionalDuties,
        m.phone,
        m.email,
        m.membershipNumber,
        status
      ]);
    })
    .sort((a, b) => {
      if (state.memberSort === "school") {
        const sA = sMap.get(a.schoolId)?.name || "zzz";
        const sB = sMap.get(b.schoolId)?.name || "zzz";
        const cmp = TurkishText.compare(sA, sB);
        if (cmp !== 0) return cmp;
        return TurkishText.compare(fullNameOf(a), fullNameOf(b));
      }
      if (state.memberSort === "recent") {
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      }
      return TurkishText.compare(fullNameOf(a), fullNameOf(b));
    });

  els.main.innerHTML = `
    <div class="search-box">
      <span>🔍</span>
      <input id="member-search-input" type="search" placeholder="Ad, okul, branş, görev veya tel ara" value="${escapeHTML(
        state.memberSearch
      )}" />
    </div>

    <div class="filter-row">
      <select id="member-status-select" class="filter-select" aria-label="Durum filtresi">
        <option value="all" ${state.memberStatusFilter === "all" ? "selected" : ""}>Durum: Tümü</option>
        <option value="active" ${state.memberStatusFilter === "active" ? "selected" : ""}>Aktif Üyeler</option>
        <option value="onaysiz" ${state.memberStatusFilter === "onaysiz" ? "selected" : ""}>Onaysız Üyeler</option>
        <option value="passive" ${state.memberStatusFilter === "passive" ? "selected" : ""}>Çekilme / Pasif</option>
        <option value="officers" ${state.memberStatusFilter === "officers" ? "selected" : ""}>Sendika Görevlileri</option>
      </select>

      <select id="member-school-select" class="filter-select" aria-label="Okul filtresi">
        <option value="">Tüm Okullar</option>
        ${schoolsWithMembers
          .map(
            (s) =>
              `<option value="${escapeHTML(s.id)}" ${
                state.memberSchoolFilter === s.id ? "selected" : ""
              }>${escapeHTML(s.name)}</option>`
          )
          .join("")}
      </select>

      <select id="member-role-select" class="filter-select" aria-label="Sendika görevi filtresi">
        <option value="">Tüm Sendika Görevleri</option>
        ${unionRoles
          .map(
            (r) =>
              `<option value="${escapeHTML(r)}" ${
                state.memberUnionRoleFilter === r ? "selected" : ""
              }>${escapeHTML(r)}</option>`
          )
          .join("")}
      </select>

      <select id="member-sort-select" class="filter-select" aria-label="Sıralama">
        <option value="name" ${state.memberSort === "name" ? "selected" : ""}>Sırala: Ad Soyad</option>
        <option value="school" ${state.memberSort === "school" ? "selected" : ""}>Sırala: Okul</option>
        <option value="recent" ${state.memberSort === "recent" ? "selected" : ""}>Sırala: Son Eklenen</option>
      </select>
    </div>

    <div class="section-header">
      <h2 class="section-title">${filtered.length} üye gösteriliyor</h2>
    </div>

    <div class="card" id="members-list-card">
      ${
        filtered.length === 0
          ? `<div class="card-pad" style="color:var(--text-secondary)">Aramanızla eşleşen üye bulunamadı.</div>`
          : filtered
              .map((m) => {
                const schoolName = sMap.get(m.schoolId)?.name || "Okul atanmamış";
                const telURL = PhoneUtilities.telURL(m.phone);
                const officerBadge = isUnionOfficerRole(m.unionRole)
                  ? `<span class="badge badge-accent">${escapeHTML(m.unionRole)}</span>`
                  : "";
                const status = resolveApprovalStatus(m);
                const statusBadge =
                  status === "Onaysız"
                    ? `<span class="badge badge-orange">Onaysız</span>`
                    : status === "Üyelikten Çekilme" || m.isActive === false
                    ? `<span class="badge badge-muted">Çekilme</span>`
                    : "";
                return `
                  <div class="list-row" data-member-id="${escapeHTML(m.id)}">
                    <div class="avatar ${m.isActive === false ? "passive" : ""}">${escapeHTML(
                  TurkishText.initials(m.firstName, m.lastName)
                )}</div>
                    <div class="row-main">
                      <div class="row-title">${escapeHTML(fullNameOf(m) || "İsimsiz Üye")} ${statusBadge}</div>
                      <div class="row-sub">${escapeHTML(schoolName)}</div>
                      <div class="row-meta">
                        <span>${escapeHTML(m.schoolRole || "")}${m.branch ? ` • ${escapeHTML(m.branch)}` : ""}</span>
                        ${officerBadge}
                      </div>
                    </div>
                    ${
                      telURL
                        ? `<a class="call-chip" href="${escapeHTML(telURL)}" aria-label="Ara" data-stop-prop="1">📞</a>`
                        : ""
                    }
                  </div>
                `;
              })
              .join("")
      }
    </div>
  `;

  const searchInput = document.getElementById("member-search-input");
  searchInput.addEventListener("input", (e) => {
    state.memberSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderMembers(sMap);
    const nextInput = document.getElementById("member-search-input");
    nextInput.focus();
    nextInput.setSelectionRange(pos, pos);
  });

  document.getElementById("member-status-select").onchange = (e) => {
    state.memberStatusFilter = e.target.value;
    renderMembers(sMap);
  };
  document.getElementById("member-school-select").onchange = (e) => {
    state.memberSchoolFilter = e.target.value;
    renderMembers(sMap);
  };
  document.getElementById("member-role-select").onchange = (e) => {
    state.memberUnionRoleFilter = e.target.value;
    renderMembers(sMap);
  };
  document.getElementById("member-sort-select").onchange = (e) => {
    state.memberSort = e.target.value;
    renderMembers(sMap);
  };

  els.main.querySelectorAll("[data-stop-prop]").forEach((a) => {
    a.addEventListener("click", (e) => e.stopPropagation());
  });
  els.main.querySelectorAll("[data-member-id]").forEach((row) => {
    row.addEventListener("click", () => openMemberDetail(row.dataset.memberId));
  });
}

/* =========================== SCHOOLS =========================== */
function renderSchools() {
  const memberCountBySchool = new Map();
  const repsBySchool = new Map();

  for (const m of state.members) {
    if (!m.schoolId) continue;
    memberCountBySchool.set(m.schoolId, (memberCountBySchool.get(m.schoolId) || 0) + 1);
    if (isWorkplaceRepRole(m.unionRole)) {
      const list = repsBySchool.get(m.schoolId) || [];
      list.push(fullNameOf(m));
      repsBySchool.set(m.schoolId, list);
    }
  }

  const filtered = state.schools.filter((s) => {
    if (state.schoolTypeFilter && s.schoolType !== state.schoolTypeFilter) return false;
    if (state.onlySchoolsWithMembers && (memberCountBySchool.get(s.id) || 0) === 0) return false;
    return TurkishText.matches(state.schoolSearch, [
      s.name,
      s.neighborhood,
      s.schoolType,
      s.institutionCode
    ]);
  });

  els.main.innerHTML = `
    <div class="search-box">
      <span>🔍</span>
      <input id="school-search-input" type="search" placeholder="Okul adı, mahalle veya kurum kodu ara" value="${escapeHTML(
        state.schoolSearch
      )}" />
    </div>

    <div class="filter-row">
      <select id="school-type-select" class="filter-select" aria-label="Okul türü filtresi">
        <option value="">Tüm Okul Türleri</option>
        ${SCHOOL_TYPES.map(
          (t) =>
            `<option value="${escapeHTML(t)}" ${
              state.schoolTypeFilter === t ? "selected" : ""
            }>${escapeHTML(t)}</option>`
        ).join("")}
      </select>

      <label class="filter-select" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
        <input id="only-members-toggle" type="checkbox" ${
          state.onlySchoolsWithMembers ? "checked" : ""
        } />
        <span>Sadece Üyesi Olanlar</span>
      </label>
    </div>

    <div class="section-header">
      <h2 class="section-title">${filtered.length} okul listeleniyor</h2>
    </div>

    <div class="card">
      ${
        filtered.length === 0
          ? `<div class="card-pad" style="color:var(--text-secondary)">Eşleşen okul bulunamadı.</div>`
          : filtered
              .map((s) => {
                const count = memberCountBySchool.get(s.id) || 0;
                const reps = repsBySchool.get(s.id) || [];
                return `
                  <button type="button" class="list-row" data-school-id="${escapeHTML(s.id)}">
                    <div class="row-main">
                      <div class="row-title">${escapeHTML(s.name)}</div>
                      <div class="row-sub">${escapeHTML(s.schoolType)}${
                  s.neighborhood ? ` • ${escapeHTML(s.neighborhood)}` : ""
                }</div>
                      ${
                        reps.length > 0
                          ? `<div class="row-meta"><span class="badge badge-orange">Temsilci: ${escapeHTML(
                              reps.join(", ")
                            )}</span></div>`
                          : ""
                      }
                    </div>
                    <span class="badge ${count > 0 ? "badge-accent" : "badge-muted"}">${count}</span>
                  </button>
                `;
              })
              .join("")
      }
    </div>
  `;

  const schoolSearchInput = document.getElementById("school-search-input");
  schoolSearchInput.addEventListener("input", (e) => {
    state.schoolSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderSchools();
    const next = document.getElementById("school-search-input");
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  document.getElementById("school-type-select").onchange = (e) => {
    state.schoolTypeFilter = e.target.value;
    renderSchools();
  };
  document.getElementById("only-members-toggle").onchange = (e) => {
    state.onlySchoolsWithMembers = e.target.checked;
    renderSchools();
  };
  els.main.querySelectorAll("[data-school-id]").forEach((row) => {
    row.addEventListener("click", () => openSchoolDetail(row.dataset.schoolId));
  });
}

/* =========================== SETTINGS =========================== */
function renderSettings() {
  const pickerSupported = isContactPickerSupported();

  els.main.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">Temsilcilik Bilgileri</h2>
    </div>
    <div class="field-group">
      <div class="field">
        <label for="setting-union-name">Sendika / Temsilcilik Adı</label>
        <input id="setting-union-name" type="text" value="${escapeHTML(state.unionName)}" />
      </div>
      <div class="field">
        <label for="setting-rep-name">İlçe Temsilcisi Adı Soyadı</label>
        <input id="setting-rep-name" type="text" placeholder="Ad Soyad girin" value="${escapeHTML(
          state.districtRepresentative
        )}" />
      </div>
    </div>

    <div class="section-header">
      <h2 class="section-title">iPhone Rehberi ile Aktarım</h2>
    </div>
    <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
      <div style="font-size:14px;line-height:1.45">
        <strong>Doğrudan Rehber Seçici:</strong> ${
          pickerSupported
            ? '<span class="badge badge-green">Aktif</span> Doğrudan iPhone Kişiler penceresi açılır.'
            : '<span class="badge badge-orange">Safari Ayarı Gerekli</span> iPhone Kişiler penceresini açmak için tek seferlik Safari ayarı gerekir; ayrıca <code>.vcf</code> dosyasıyla ayarsız da alabilirsiniz.'
        }
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-secondary" id="settings-contacts-import">Rehberden Kişi Aktar</button>
        <button type="button" class="btn btn-neutral" id="settings-contacts-guide">Rehber Ayarı Nasıl Açılır?</button>
      </div>
    </div>

    <div class="section-header">
      <h2 class="section-title">Yedekleme ve Excel (CSV)</h2>
    </div>
    <div class="card card-pad" style="display:flex;flex-direction:column;gap:8px">
      <button type="button" class="btn btn-primary btn-block" id="btn-export-json">JSON Yedek İndir</button>
      <button type="button" class="btn btn-secondary btn-block" id="btn-import-json">JSON Yedek Geri Yükle</button>
      <button type="button" class="btn btn-neutral btn-block" id="btn-export-csv">Üye Listesini CSV (Excel) İndir</button>
      <p style="margin:4px 0 0;font-size:12px;color:var(--text-secondary);line-height:1.4">
        JSON yedeği tüm okul ve üye kayıtlarınızı kayıpsız saklar ve iOS/Mac uygulamasıyla aynı formattadır.
      </p>
    </div>

    <div class="section-header">
      <h2 class="section-title">Okul Kataloğu</h2>
    </div>
    <div class="card">
      <div class="kv-row">
        <span class="kv-label">Kayıtlı Okul</span>
        <span class="kv-value">${state.schools.length}</span>
      </div>
      <div class="kv-row">
        <span class="kv-label">Kayıtlı Üye</span>
        <span class="kv-value">${state.members.length}</span>
      </div>
      <div class="card-pad">
        <button type="button" class="btn btn-secondary btn-block" id="btn-restore-schools">Eksik Bayrampaşa Okullarını Tamamla (${
          BAYRAMPASA_SCHOOLS_CATALOG.length
        })</button>
      </div>
    </div>

    <div class="card card-pad">
      <div style="font-size:13px;color:var(--text-secondary);line-height:1.45">
        <strong>Yerel Depolama:</strong> Tüm veriler yalnızca bu iPhone içinde (IndexedDB) saklanır ve internetsiz çalışır. İleride ortak paylaşım istenirse JSON yedeğiyle kolayca aktarılabilir.
      </div>
    </div>
  `;

  document.getElementById("setting-union-name").addEventListener("change", async (e) => {
    state.unionName = e.target.value.trim() || "Bayrampaşa Sendika";
    await db.setMeta("unionName", state.unionName);
    showToast("Sendika adı kaydedildi");
  });

  document.getElementById("setting-rep-name").addEventListener("change", async (e) => {
    state.districtRepresentative = e.target.value.trim();
    await db.setMeta("districtRepresentative", state.districtRepresentative);
    showToast("Temsilci adı kaydedildi");
  });

  document.getElementById("settings-contacts-import").onclick = () => startBatchContactsImport();
  document.getElementById("settings-contacts-guide").onclick = () => openContactsGuideDialog("batch");
  document.getElementById("btn-export-json").onclick = () => exportJSONBackup();
  document.getElementById("btn-import-json").onclick = () => {
    els.jsonImportInput.value = "";
    els.jsonImportInput.click();
  };
  document.getElementById("btn-export-csv").onclick = () => exportMembersCSV();
  document.getElementById("btn-restore-schools").onclick = async () => {
    const added = await db.restoreMissingSchools();
    await reloadData();
    render();
    showToast(added === 0 ? "Tüm katalog okulları zaten kayıtlı" : `${added} eksik okul eklendi`);
  };
}

/* =========================== MEMBER DETAIL =========================== */
function openMemberDetail(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;

  const school = member.schoolId ? schoolsMap().get(member.schoolId) : null;
  const telURL = PhoneUtilities.telURL(member.phone);
  const smsURL = PhoneUtilities.smsURL(member.phone);
  const waURL = PhoneUtilities.whatsAppURL(member.phone);
  const mailURL = PhoneUtilities.emailURL(member.email);
  const initials = TurkishText.initials(member.firstName, member.lastName);
  const status = resolveApprovalStatus(member);
  const statusBadgeClass =
    status === "Aktif" ? "badge-green" : status === "Onaysız" ? "badge-orange" : "badge-muted";

  els.memberDetailDialog.innerHTML = `
    <div class="sheet-header">
      <button type="button" class="text-btn" id="md-close">Kapat</button>
      <h2 class="sheet-title">Üye Detayı</h2>
      <button type="button" class="text-btn" id="md-edit">Düzenle</button>
    </div>
    <div class="sheet-body">
      <div class="card card-pad" style="display:flex;align-items:center;gap:14px">
        <div class="avatar lg ${member.isActive === false ? "passive" : ""}">${escapeHTML(initials)}</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="font-size:20px;font-weight:800">${escapeHTML(fullNameOf(member) || "İsimsiz Üye")}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="badge badge-accent">${escapeHTML(member.unionRole || "Üye")}</span>
            <span class="badge ${statusBadgeClass}">${escapeHTML(status)}</span>
          </div>
        </div>
      </div>

      ${
        telURL || mailURL
          ? `
        <div class="quick-contact-bar">
          ${telURL ? `<a class="quick-contact-btn call" href="${escapeHTML(telURL)}"><span>📞</span><span>Ara</span></a>` : ""}
          ${smsURL ? `<a class="quick-contact-btn sms" href="${escapeHTML(smsURL)}"><span>💬</span><span>SMS</span></a>` : ""}
          ${
            waURL
              ? `<a class="quick-contact-btn wa" href="${escapeHTML(
                  waURL
                )}" target="_blank" rel="noopener"><span>🟢</span><span>WhatsApp</span></a>`
              : ""
          }
          ${mailURL ? `<a class="quick-contact-btn mail" href="${escapeHTML(mailURL)}"><span>✉️</span><span>E-posta</span></a>` : ""}
        </div>
      `
          : ""
      }

      <div class="card">
        <div class="kv-row">
          <span class="kv-label">Çalıştığı Okul</span>
          <span class="kv-value">
            ${
              school
                ? `<button type="button" class="text-btn" style="padding:0;text-align:right" id="md-open-school">${escapeHTML(
                    school.name
                  )}</button>`
                : "Atanmamış"
            }
          </span>
        </div>
        <div class="kv-row">
          <span class="kv-label">Okuldaki Görevi</span>
          <span class="kv-value">${escapeHTML(member.schoolRole || "-")}</span>
        </div>
        ${
          member.branch
            ? `<div class="kv-row"><span class="kv-label">Branşı</span><span class="kv-value">${escapeHTML(
                member.branch
              )}</span></div>`
            : ""
        }
        ${
          member.additionalDuties
            ? `<div class="kv-row"><span class="kv-label">Ek Görevler</span><span class="kv-value">${escapeHTML(
                member.additionalDuties
              )}</span></div>`
            : ""
        }
      </div>

      <div class="card">
        <div class="kv-row">
          <span class="kv-label">Sendika Görevi</span>
          <span class="kv-value">${escapeHTML(member.unionRole || "Üye")}</span>
        </div>
        <div class="kv-row">
          <span class="kv-label">Onay Durumu</span>
          <span class="kv-value">${escapeHTML(status)}</span>
        </div>
        ${
          member.membershipNumber
            ? `<div class="kv-row"><span class="kv-label">Üye Sicil No</span><span class="kv-value">${escapeHTML(
                member.membershipNumber
              )}</span></div>`
            : ""
        }
        ${
          member.membershipDate
            ? `<div class="kv-row"><span class="kv-label">Üyelik Tarihi</span><span class="kv-value">${escapeHTML(
                formatDateTR(member.membershipDate)
              )}</span></div>`
            : ""
        }
      </div>

      <div class="card">
        ${
          member.phone
            ? `<button type="button" class="kv-row list-row" data-copy="${escapeHTML(
                member.phone
              )}" data-copy-label="Telefon"><span class="kv-label">Telefon</span><span class="kv-value">${escapeHTML(
                member.phone
              )} 📋</span></button>`
            : ""
        }
        ${
          member.secondaryPhone
            ? `<button type="button" class="kv-row list-row" data-copy="${escapeHTML(
                member.secondaryPhone
              )}" data-copy-label="İkinci Telefon"><span class="kv-label">İkinci Telefon</span><span class="kv-value">${escapeHTML(
                member.secondaryPhone
              )} 📋</span></button>`
            : ""
        }
        ${
          member.email
            ? `<button type="button" class="kv-row list-row" data-copy="${escapeHTML(
                member.email
              )}" data-copy-label="E-posta"><span class="kv-label">E-posta</span><span class="kv-value">${escapeHTML(
                member.email
              )} 📋</span></button>`
            : ""
        }
        ${
          member.address
            ? `<div class="kv-row"><span class="kv-label">Adres</span><span class="kv-value">${escapeHTML(
                member.address
              )}</span></div>`
            : ""
        }
        ${
          !member.phone && !member.secondaryPhone && !member.email && !member.address
            ? `<div class="card-pad" style="color:var(--text-secondary)">Kayıtlı iletişim bilgisi bulunmuyor.</div>`
            : ""
        }
      </div>

      ${
        member.notes
          ? `<div class="card card-pad"><div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px">Notlar</div><div style="white-space:pre-wrap">${escapeHTML(
              member.notes
            )}</div></div>`
          : ""
      }

      <button type="button" class="btn btn-danger btn-block" id="md-delete">Üye Kaydını Sil</button>
    </div>
  `;

  openSheet(els.memberDetailDialog);
  document.getElementById("md-close").onclick = () => els.memberDetailDialog.close();
  document.getElementById("md-edit").onclick = () => {
    els.memberDetailDialog.close();
    openMemberForm(member, null);
  };
  document.getElementById("md-open-school")?.addEventListener("click", () => {
    els.memberDetailDialog.close();
    openSchoolDetail(school.id);
  });
  els.memberDetailDialog.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        showToast(`${btn.dataset.copyLabel} kopyalandı`);
      } catch {
        showToast("Kopyalanamadı");
      }
    });
  });
  document.getElementById("md-delete").onclick = async () => {
    if (!confirm(`${fullNameOf(member)} kaydını silmek istiyor musunuz?`)) return;
    await db.deleteMember(member.id);
    await reloadData();
    els.memberDetailDialog.close();
    render();
    showToast("Üye silindi");
  };
}

/* =========================== MEMBER FORM =========================== */
function openMemberForm(existingMember, preselectedSchool) {
  const isEdit = Boolean(existingMember);
  const schoolRoleInPresets = SCHOOL_ROLE_PRESETS.includes(existingMember?.schoolRole);
  const unionRoleInPresets = UNION_ROLE_PRESETS.includes(existingMember?.unionRole);

  state.activeMemberFormDraft = {
    id: existingMember?.id || null,
    createdAt: existingMember?.createdAt || null,
    firstName: existingMember?.firstName || "",
    lastName: existingMember?.lastName || "",
    approvalStatus: existingMember ? resolveApprovalStatus(existingMember) : "Aktif",
    schoolId: existingMember?.schoolId || preselectedSchool?.id || null,
    schoolRolePreset: existingMember
      ? schoolRoleInPresets
        ? existingMember.schoolRole
        : "Diğer"
      : "Öğretmen",
    customSchoolRole: existingMember && !schoolRoleInPresets ? existingMember.schoolRole || "" : "",
    branch: existingMember?.branch || "",
    additionalDuties: existingMember?.additionalDuties || "",
    unionRolePreset: existingMember
      ? unionRoleInPresets
        ? existingMember.unionRole
        : "Diğer"
      : "Üye",
    customUnionRole: existingMember && !unionRoleInPresets ? existingMember.unionRole || "" : "",
    membershipNumber: existingMember?.membershipNumber || "",
    membershipDate: existingMember?.membershipDate ? existingMember.membershipDate.slice(0, 10) : "",
    phone: existingMember?.phone || "",
    secondaryPhone: existingMember?.secondaryPhone || "",
    email: existingMember?.email || "",
    address: existingMember?.address || "",
    notes: existingMember?.notes || ""
  };

  renderMemberFormDialog(isEdit);
  openSheet(els.memberFormDialog);
}

function renderMemberFormDialog(isEdit) {
  const d = state.activeMemberFormDraft;
  const selectedSchool = d.schoolId ? schoolsMap().get(d.schoolId) : null;

  els.memberFormDialog.innerHTML = `
    <div class="sheet-header">
      <button type="button" class="text-btn" id="mf-cancel">İptal</button>
      <h2 class="sheet-title">${isEdit ? "Üyeyi Düzenle" : "Yeni Üye"}</h2>
      <button type="button" class="text-btn" id="mf-save">Kaydet</button>
    </div>
    <div class="sheet-body">
      ${
        !isEdit
          ? `<button type="button" class="btn btn-secondary btn-block" id="mf-fill-from-contacts">📇 iPhone Rehberden Doldur</button>`
          : ""
      }

      <div class="field-group">
        <div class="field">
          <label for="mf-first">Ad *</label>
          <input id="mf-first" type="text" autocomplete="given-name" placeholder="Örn. Ahmet" value="${escapeHTML(
            d.firstName
          )}" />
        </div>
        <div class="field">
          <label for="mf-last">Soyad *</label>
          <input id="mf-last" type="text" autocomplete="family-name" placeholder="Örn. Yılmaz" value="${escapeHTML(
            d.lastName
          )}" />
        </div>
        <div class="field">
          <label for="mf-approval-status">Onay Durumu</label>
          <select id="mf-approval-status">
            ${APPROVAL_STATUSES.map(
              (s) => `<option value="${escapeHTML(s)}" ${d.approvalStatus === s ? "selected" : ""}>${escapeHTML(s)}</option>`
            ).join("")}
          </select>
        </div>
      </div>

      <div class="field-group">
        <div class="field">
          <label>Çalıştığı Okul</label>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <button type="button" class="text-btn" style="padding:4px 0;text-align:left" id="mf-pick-school">
              ${escapeHTML(selectedSchool ? selectedSchool.name : "Okul Seç ›")}
            </button>
            ${
              selectedSchool
                ? `<button type="button" class="text-btn" style="color:var(--red)" id="mf-clear-school">Kaldır</button>`
                : ""
            }
          </div>
        </div>
        <div class="field">
          <label for="mf-school-role">Okuldaki Görevi</label>
          <select id="mf-school-role">
            ${SCHOOL_ROLE_PRESETS.map(
              (r) => `<option value="${escapeHTML(r)}" ${d.schoolRolePreset === r ? "selected" : ""}>${escapeHTML(r)}</option>`
            ).join("")}
          </select>
        </div>
        ${
          d.schoolRolePreset === "Diğer"
            ? `<div class="field"><label for="mf-school-role-custom">Özel Okul Görevi</label><input id="mf-school-role-custom" type="text" value="${escapeHTML(
                d.customSchoolRole
              )}" /></div>`
            : ""
        }
        <div class="field">
          <label for="mf-branch">Branş</label>
          <input id="mf-branch" type="text" placeholder="Örn. Matematik, Sınıf" value="${escapeHTML(d.branch)}" />
        </div>
        <div class="field">
          <label for="mf-extra-duties">Ek Görevler / Komisyonlar</label>
          <textarea id="mf-extra-duties" rows="2" placeholder="Örn. Zümre Başkanı">${escapeHTML(
            d.additionalDuties
          )}</textarea>
        </div>
      </div>

      <div class="field-group">
        <div class="field">
          <label for="mf-union-role">Sendikadaki Görevi</label>
          <select id="mf-union-role">
            ${UNION_ROLE_PRESETS.map(
              (r) => `<option value="${escapeHTML(r)}" ${d.unionRolePreset === r ? "selected" : ""}>${escapeHTML(r)}</option>`
            ).join("")}
          </select>
        </div>
        ${
          d.unionRolePreset === "Diğer"
            ? `<div class="field"><label for="mf-union-role-custom">Özel Sendika Görevi</label><input id="mf-union-role-custom" type="text" value="${escapeHTML(
                d.customUnionRole
              )}" /></div>`
            : ""
        }
        <div class="field">
          <label for="mf-member-no">Üye Sicil / Sendika No</label>
          <input id="mf-member-no" type="text" value="${escapeHTML(d.membershipNumber)}" />
        </div>
        <div class="field">
          <label for="mf-member-date">Üyelik Tarihi (İsteğe bağlı)</label>
          <input id="mf-member-date" type="date" value="${escapeHTML(d.membershipDate)}" />
        </div>
      </div>

      <div class="field-group">
        <div class="field">
          <label for="mf-phone">Telefon</label>
          <input id="mf-phone" type="tel" autocomplete="tel" placeholder="05xx xxx xx xx" value="${escapeHTML(
            d.phone
          )}" />
        </div>
        <div class="field">
          <label for="mf-phone2">İkinci Telefon</label>
          <input id="mf-phone2" type="tel" value="${escapeHTML(d.secondaryPhone)}" />
        </div>
        <div class="field">
          <label for="mf-email">E-posta</label>
          <input id="mf-email" type="email" autocomplete="email" value="${escapeHTML(d.email)}" />
        </div>
        <div class="field">
          <label for="mf-address">Adres</label>
          <textarea id="mf-address" rows="2">${escapeHTML(d.address)}</textarea>
        </div>
      </div>

      <div class="field-group">
        <div class="field">
          <label for="mf-notes">Notlar</label>
          <textarea id="mf-notes" rows="3">${escapeHTML(d.notes)}</textarea>
        </div>
      </div>
    </div>
  `;

  const syncDraftFromInputs = () => {
    d.firstName = document.getElementById("mf-first").value;
    d.lastName = document.getElementById("mf-last").value;
    d.approvalStatus = document.getElementById("mf-approval-status").value;
    d.schoolRolePreset = document.getElementById("mf-school-role").value;
    const customSchoolEl = document.getElementById("mf-school-role-custom");
    if (customSchoolEl) d.customSchoolRole = customSchoolEl.value;
    d.branch = document.getElementById("mf-branch").value;
    d.additionalDuties = document.getElementById("mf-extra-duties").value;
    d.unionRolePreset = document.getElementById("mf-union-role").value;
    const customUnionEl = document.getElementById("mf-union-role-custom");
    if (customUnionEl) d.customUnionRole = customUnionEl.value;
    d.membershipNumber = document.getElementById("mf-member-no").value;
    d.membershipDate = document.getElementById("mf-member-date").value;
    d.phone = document.getElementById("mf-phone").value;
    d.secondaryPhone = document.getElementById("mf-phone2").value;
    d.email = document.getElementById("mf-email").value;
    d.address = document.getElementById("mf-address").value;
    d.notes = document.getElementById("mf-notes").value;
  };

  document.getElementById("mf-cancel").onclick = () => els.memberFormDialog.close();
  document.getElementById("mf-school-role").onchange = () => {
    syncDraftFromInputs();
    renderMemberFormDialog(isEdit);
  };
  document.getElementById("mf-union-role").onchange = () => {
    syncDraftFromInputs();
    renderMemberFormDialog(isEdit);
  };
  document.getElementById("mf-pick-school").onclick = () => {
    syncDraftFromInputs();
    openSchoolPicker((pickedSchool) => {
      d.schoolId = pickedSchool.id;
      renderMemberFormDialog(isEdit);
    });
  };
  document.getElementById("mf-clear-school")?.addEventListener("click", () => {
    syncDraftFromInputs();
    d.schoolId = null;
    renderMemberFormDialog(isEdit);
  });
  document.getElementById("mf-fill-from-contacts")?.addEventListener("click", () => {
    syncDraftFromInputs();
    startSingleContactFill(() => renderMemberFormDialog(isEdit));
  });

  document.getElementById("mf-save").onclick = async () => {
    syncDraftFromInputs();
    const firstName = d.firstName.trim();
    const lastName = d.lastName.trim();
    if (!firstName || !lastName) {
      alert("Lütfen üyenin Ad ve Soyad bilgilerini girin.");
      return;
    }

    const now = new Date().toISOString();
    const resolvedSchoolRole =
      d.schoolRolePreset === "Diğer" ? d.customSchoolRole.trim() || "Diğer" : d.schoolRolePreset;
    const resolvedUnionRole =
      d.unionRolePreset === "Diğer" ? d.customUnionRole.trim() || "Diğer" : d.unionRolePreset;

    const record = {
      id: d.id || generateUUID(),
      firstName,
      lastName,
      membershipNumber: d.membershipNumber.trim(),
      branch: d.branch.trim(),
      schoolId: d.schoolId || null,
      schoolRole: resolvedSchoolRole,
      additionalDuties: d.additionalDuties.trim(),
      unionRole: resolvedUnionRole,
      phone: d.phone.trim(),
      secondaryPhone: d.secondaryPhone.trim(),
      email: d.email.trim(),
      address: d.address.trim(),
      notes: d.notes.trim(),
      isActive: d.approvalStatus !== "Üyelikten Çekilme",
      approvalStatus: d.approvalStatus,
      membershipDate: d.membershipDate ? new Date(d.membershipDate).toISOString() : null,
      createdAt: d.createdAt || now,
      updatedAt: now
    };

    await db.putMember(record);
    await reloadData();
    els.memberFormDialog.close();
    render();
    showToast(isEdit ? "Üye güncellendi" : "Yeni üye eklendi");
  };
}

/* =========================== SCHOOL PICKER =========================== */
function openSchoolPicker(onSelect) {
  state.schoolPickerOnSelect = onSelect;
  let pickerSearch = "";
  let pickerType = "";

  const drawPicker = () => {
    const filtered = state.schools.filter((s) => {
      if (pickerType && s.schoolType !== pickerType) return false;
      return TurkishText.matches(pickerSearch, [s.name, s.neighborhood, s.schoolType]);
    });

    els.schoolPickerDialog.innerHTML = `
      <div class="sheet-header">
        <button type="button" class="text-btn" id="sp-close">Kapat</button>
        <h2 class="sheet-title">Okul Seç</h2>
        <span style="width:44px"></span>
      </div>
      <div class="sheet-body">
        <div class="search-box">
          <span>🔍</span>
          <input id="sp-search" type="search" placeholder="Okul veya mahalle ara" value="${escapeHTML(
            pickerSearch
          )}" />
        </div>
        <select id="sp-type" class="filter-select" style="width:100%">
          <option value="">Tüm Okul Türleri</option>
          ${SCHOOL_TYPES.map(
            (t) => `<option value="${escapeHTML(t)}" ${pickerType === t ? "selected" : ""}>${escapeHTML(t)}</option>`
          ).join("")}
        </select>
        <div class="card">
          ${
            filtered.length === 0
              ? `<div class="card-pad" style="color:var(--text-secondary)">Eşleşen okul bulunamadı.</div>`
              : filtered
                  .map(
                    (s) => `
                  <button type="button" class="list-row" data-pick-school="${escapeHTML(s.id)}">
                    <div class="row-main">
                      <div class="row-title">${escapeHTML(s.name)}</div>
                      <div class="row-sub">${escapeHTML(s.schoolType)}${
                      s.neighborhood ? ` • ${escapeHTML(s.neighborhood)}` : ""
                    }</div>
                    </div>
                  </button>
                `
                  )
                  .join("")
          }
        </div>
      </div>
    `;

    document.getElementById("sp-close").onclick = () => els.schoolPickerDialog.close();
    const input = document.getElementById("sp-search");
    input.addEventListener("input", (e) => {
      pickerSearch = e.target.value;
      const pos = e.target.selectionStart;
      drawPicker();
      const next = document.getElementById("sp-search");
      next.focus();
      next.setSelectionRange(pos, pos);
    });
    document.getElementById("sp-type").onchange = (e) => {
      pickerType = e.target.value;
      drawPicker();
    };
    els.schoolPickerDialog.querySelectorAll("[data-pick-school]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = schoolsMap().get(btn.dataset.pickSchool);
        els.schoolPickerDialog.close();
        if (picked && state.schoolPickerOnSelect) {
          state.schoolPickerOnSelect(picked);
        }
      });
    });
  };

  drawPicker();
  openSheet(els.schoolPickerDialog);
}

/* =========================== SCHOOL DETAIL & FORM =========================== */
function openSchoolDetail(schoolId) {
  const school = schoolsMap().get(schoolId);
  if (!school) return;

  const schoolMembers = state.members
    .filter((m) => m.schoolId === school.id)
    .sort((a, b) => {
      const aRep = isWorkplaceRepRole(a.unionRole);
      const bRep = isWorkplaceRepRole(b.unionRole);
      if (aRep !== bRep) return aRep ? -1 : 1;
      const aOff = isUnionOfficerRole(a.unionRole);
      const bOff = isUnionOfficerRole(b.unionRole);
      if (aOff !== bOff) return aOff ? -1 : 1;
      return TurkishText.compare(fullNameOf(a), fullNameOf(b));
    });

  const telURL = PhoneUtilities.telURL(school.phone);

  els.schoolDetailDialog.innerHTML = `
    <div class="sheet-header">
      <button type="button" class="text-btn" id="sd-close">Kapat</button>
      <h2 class="sheet-title">Okul Detayı</h2>
      <button type="button" class="text-btn" id="sd-edit">Düzenle</button>
    </div>
    <div class="sheet-body">
      <div class="card card-pad">
        <div style="font-size:19px;font-weight:800">${escapeHTML(school.name)}</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:4px">${escapeHTML(
          school.schoolType
        )}${school.neighborhood ? ` • ${escapeHTML(school.neighborhood)}` : ""}</div>
      </div>

      <div class="card">
        ${
          school.institutionCode
            ? `<div class="kv-row"><span class="kv-label">MEB Kurum Kodu</span><span class="kv-value">${escapeHTML(
                school.institutionCode
              )}</span></div>`
            : ""
        }
        ${
          school.phone
            ? `<div class="kv-row"><span class="kv-label">Okul Telefonu</span><span class="kv-value">${
                telURL
                  ? `<a href="${escapeHTML(telURL)}" style="color:var(--accent);text-decoration:none">${escapeHTML(
                      school.phone
                    )}</a>`
                  : escapeHTML(school.phone)
              }</span></div>`
            : ""
        }
        ${
          school.address
            ? `<div class="kv-row"><span class="kv-label">Adres</span><span class="kv-value">${escapeHTML(
                school.address
              )}</span></div>`
            : ""
        }
        ${
          school.notes
            ? `<div class="kv-row"><span class="kv-label">Notlar</span><span class="kv-value">${escapeHTML(
                school.notes
              )}</span></div>`
            : ""
        }
      </div>

      <button type="button" class="btn btn-primary btn-block" id="sd-add-member">+ Bu Okula Üye Ekle</button>

      <div class="section-header">
        <h2 class="section-title">Okuldaki Üyeler (${schoolMembers.length})</h2>
      </div>
      <div class="card">
        ${
          schoolMembers.length === 0
            ? `<div class="card-pad" style="color:var(--text-secondary)">Bu okulda henüz kayıtlı üye bulunmuyor.</div>`
            : schoolMembers
                .map(
                  (m) => `
                <button type="button" class="list-row" data-sd-member="${escapeHTML(m.id)}">
                  <div class="avatar">${escapeHTML(TurkishText.initials(m.firstName, m.lastName))}</div>
                  <div class="row-main">
                    <div class="row-title">${escapeHTML(fullNameOf(m))}</div>
                    <div class="row-sub">${escapeHTML(m.schoolRole || "")}${
                    m.branch ? ` • ${escapeHTML(m.branch)}` : ""
                  }</div>
                  </div>
                  ${
                    isUnionOfficerRole(m.unionRole)
                      ? `<span class="badge badge-accent">${escapeHTML(m.unionRole)}</span>`
                      : ""
                  }
                </button>
              `
                )
                .join("")
        }
      </div>

      <button type="button" class="btn btn-danger btn-block" id="sd-delete">Okul Kaydını Sil</button>
    </div>
  `;

  openSheet(els.schoolDetailDialog);
  document.getElementById("sd-close").onclick = () => els.schoolDetailDialog.close();
  document.getElementById("sd-edit").onclick = () => {
    els.schoolDetailDialog.close();
    openSchoolForm(school);
  };
  document.getElementById("sd-add-member").onclick = () => {
    els.schoolDetailDialog.close();
    openMemberForm(null, school);
  };
  els.schoolDetailDialog.querySelectorAll("[data-sd-member]").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.schoolDetailDialog.close();
      openMemberDetail(btn.dataset.sdMember);
    });
  });
  document.getElementById("sd-delete").onclick = async () => {
    const warn =
      schoolMembers.length > 0
        ? `${school.name} okulunda ${schoolMembers.length} üye var. Okul silinirse üyeler silinmez, yalnızca okul bağlantıları kaldırılır. Devam edilsin mi?`
        : `${school.name} kaydını silmek istiyor musunuz?`;
    if (!confirm(warn)) return;
    await db.deleteSchool(school.id);
    await reloadData();
    els.schoolDetailDialog.close();
    render();
    showToast("Okul silindi");
  };
}

function openSchoolForm(existingSchool) {
  const isEdit = Boolean(existingSchool);
  const matchedNeighborhood = BAYRAMPASA_NEIGHBORHOODS.find(
    (n) => TurkishText.folded(n) === TurkishText.folded(existingSchool?.neighborhood || "")
  );

  let neighborhoodSelection = matchedNeighborhood || (existingSchool?.neighborhood ? "Diğer" : "Altıntepsi");
  let customNeighborhood = !matchedNeighborhood && existingSchool?.neighborhood ? existingSchool.neighborhood : "";

  const drawForm = (vals) => {
    els.schoolFormDialog.innerHTML = `
      <div class="sheet-header">
        <button type="button" class="text-btn" id="sf-cancel">İptal</button>
        <h2 class="sheet-title">${isEdit ? "Okulu Düzenle" : "Yeni Okul"}</h2>
        <button type="button" class="text-btn" id="sf-save">Kaydet</button>
      </div>
      <div class="sheet-body">
        <div class="field-group">
          <div class="field">
            <label for="sf-name">Okul / Kurum Adı *</label>
            <input id="sf-name" type="text" value="${escapeHTML(vals.name)}" />
          </div>
          <div class="field">
            <label for="sf-type">Okul Türü</label>
            <select id="sf-type">
              ${SCHOOL_TYPES.map(
                (t) => `<option value="${escapeHTML(t)}" ${vals.schoolType === t ? "selected" : ""}>${escapeHTML(t)}</option>`
              ).join("")}
            </select>
          </div>
          <div class="field">
            <label for="sf-neighborhood">Mahalle</label>
            <select id="sf-neighborhood">
              ${BAYRAMPASA_NEIGHBORHOODS.map(
                (n) => `<option value="${escapeHTML(n)}" ${neighborhoodSelection === n ? "selected" : ""}>${escapeHTML(n)}</option>`
              ).join("")}
            </select>
          </div>
          ${
            neighborhoodSelection === "Diğer"
              ? `<div class="field"><label for="sf-neighborhood-custom">Mahalle Adı</label><input id="sf-neighborhood-custom" type="text" value="${escapeHTML(
                  customNeighborhood
                )}" /></div>`
              : ""
          }
          <div class="field">
            <label for="sf-code">MEB Kurum Kodu</label>
            <input id="sf-code" type="text" inputmode="numeric" value="${escapeHTML(vals.institutionCode)}" />
          </div>
        </div>

        <div class="field-group">
          <div class="field">
            <label for="sf-phone">Okul Telefonu</label>
            <input id="sf-phone" type="tel" value="${escapeHTML(vals.phone)}" />
          </div>
          <div class="field">
            <label for="sf-address">Adres</label>
            <textarea id="sf-address" rows="2">${escapeHTML(vals.address)}</textarea>
          </div>
          <div class="field">
            <label for="sf-notes">Notlar</label>
            <textarea id="sf-notes" rows="3">${escapeHTML(vals.notes)}</textarea>
          </div>
        </div>
      </div>
    `;

    const collectVals = () => ({
      name: document.getElementById("sf-name").value,
      schoolType: document.getElementById("sf-type").value,
      institutionCode: document.getElementById("sf-code").value,
      phone: document.getElementById("sf-phone").value,
      address: document.getElementById("sf-address").value,
      notes: document.getElementById("sf-notes").value
    });

    document.getElementById("sf-cancel").onclick = () => els.schoolFormDialog.close();
    document.getElementById("sf-neighborhood").onchange = (e) => {
      const current = collectVals();
      neighborhoodSelection = e.target.value;
      drawForm(current);
    };
    document.getElementById("sf-save").onclick = async () => {
      const current = collectVals();
      const customEl = document.getElementById("sf-neighborhood-custom");
      if (customEl) customNeighborhood = customEl.value;

      const name = current.name.trim();
      if (!name) {
        alert("Lütfen okul adını girin.");
        return;
      }

      const now = new Date().toISOString();
      const record = {
        id: existingSchool?.id || generateUUID(),
        name,
        schoolType: current.schoolType,
        neighborhood:
          neighborhoodSelection === "Diğer" ? customNeighborhood.trim() || "Diğer" : neighborhoodSelection,
        institutionCode: current.institutionCode.trim(),
        phone: current.phone.trim(),
        address: current.address.trim(),
        notes: current.notes.trim(),
        createdAt: existingSchool?.createdAt || now,
        updatedAt: now
      };

      await db.putSchool(record);
      await reloadData();
      els.schoolFormDialog.close();
      render();
      showToast(isEdit ? "Okul güncellendi" : "Yeni okul eklendi");
    };
  };

  drawForm({
    name: existingSchool?.name || "",
    schoolType: existingSchool?.schoolType || "İlkokul",
    institutionCode: existingSchool?.institutionCode || "",
    phone: existingSchool?.phone || "",
    address: existingSchool?.address || "",
    notes: existingSchool?.notes || ""
  });

  els.schoolFormDialog.open ? null : openSheet(els.schoolFormDialog);
}

/* =========================== CONTACTS IMPORT (iPHONE REHBER) =========================== */
let singleContactCallback = null;

async function startSingleContactFill(onDone) {
  singleContactCallback = onDone;
  if (isContactPickerSupported()) {
    try {
      const picked = await navigator.contacts.select(["name", "tel", "email"], { multiple: false });
      const normalized = normalizePickedContacts(picked);
      if (normalized.length > 0 && state.activeMemberFormDraft) {
        applyContactToDraft(normalized[0], state.activeMemberFormDraft);
        onDone();
        showToast("Rehberden bilgiler dolduruldu");
      }
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  openContactsGuideDialog("singleFill");
}

async function startBatchContactsImport() {
  if (isContactPickerSupported()) {
    try {
      const picked = await navigator.contacts.select(["name", "tel", "email"], { multiple: true });
      const normalized = normalizePickedContacts(picked);
      if (normalized.length > 0) {
        openImportPreviewDialog(normalized);
      }
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  openContactsGuideDialog("batch");
}

function applyContactToDraft(contact, draft) {
  draft.firstName = contact.firstName || draft.firstName;
  draft.lastName = contact.lastName || draft.lastName;
  draft.phone = contact.phone || draft.phone;
  draft.secondaryPhone = contact.secondaryPhone || draft.secondaryPhone;
  draft.email = contact.email || draft.email;
  if (contact.address && !draft.address) draft.address = contact.address;
  if (contact.notes && !draft.notes) draft.notes = contact.notes;
}

function openContactsGuideDialog(mode) {
  state.vcfMode = mode;

  els.contactsDialog.innerHTML = `
    <div class="sheet-header">
      <button type="button" class="text-btn" id="cg-close">Kapat</button>
      <h2 class="sheet-title">iPhone Rehberinden Al</h2>
      <span style="width:44px"></span>
    </div>
    <div class="sheet-body">
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
        <div style="font-weight:700;font-size:16px">1. Yöntem: vCard (.vcf) Dosyası ile Al (Hemen Çalışır)</div>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);line-height:1.45">
          iPhone'da <strong>Kişiler</strong> uygulamasında istediğiniz kişinin (veya bir listenin) <strong>Kişiyi Paylaş → Dosyalara Kaydet</strong> adımıyla <code>.vcf</code> dosyasını kaydedip buradan seçebilirsiniz.
        </p>
        <button type="button" class="btn btn-primary btn-block" id="cg-pick-vcf">📂 vCard (.vcf) Dosyası Seç</button>
      </div>

      <div class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
        <div style="font-weight:700;font-size:16px">2. Yöntem: Doğrudan iPhone Rehber Penceresini Açma (Tek Seferlik Ayar)</div>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);line-height:1.45">
          Apple Safari, güvenlik nedeniyle rehber seçiciyi varsayılan olarak gizler. Babanızın iPhone 11'inde bir kez şu ayarı açarsanız, bundan sonra düğmeye basınca doğrudan telefon rehberi açılır:
        </p>
        <ol class="step-list">
          <li>iPhone'da <strong>Ayarlar</strong> → <strong>Uygulamalar</strong> (veya doğrudan) <strong>Safari</strong>'ye girin.</li>
          <li>En alta inip <strong>İleri Düzey</strong>'e dokunun.</li>
          <li><strong>Özellik İşaretleri (Feature Flags)</strong> bölümünü açın.</li>
          <li><strong>Contact Picker API</strong> seçeneğini <strong>Açık</strong> konuma getirin ve uygulamayı kapatıp tekrar açın.</li>
        </ol>
        ${
          isContactPickerSupported()
            ? `<button type="button" class="btn btn-secondary btn-block" id="cg-try-native">Rehberi Şimdi Aç</button>`
            : ""
        }
      </div>
    </div>
  `;

  openSheet(els.contactsDialog);
  document.getElementById("cg-close").onclick = () => els.contactsDialog.close();
  document.getElementById("cg-pick-vcf").onclick = () => {
    els.vcfFileInput.value = "";
    els.vcfFileInput.click();
  };
  document.getElementById("cg-try-native")?.addEventListener("click", async () => {
    els.contactsDialog.close();
    if (mode === "singleFill") {
      await startSingleContactFill(singleContactCallback);
    } else {
      await startBatchContactsImport();
    }
  });
}

function isDuplicateMember(contact) {
  const phoneKey = PhoneUtilities.normalizedCompareKey(contact.phone);
  const fullFolded = TurkishText.folded(contact.fullName);

  return state.members.some((m) => {
    if (phoneKey) {
      const mKey = PhoneUtilities.normalizedCompareKey(m.phone);
      if (mKey && mKey === phoneKey) return true;
    }
    if (fullFolded && TurkishText.folded(fullNameOf(m)) === fullFolded) {
      return true;
    }
    return false;
  });
}

function openImportPreviewDialog(contacts) {
  state.pendingImportContacts = contacts.map((c) => {
    const dup = isDuplicateMember(c);
    return {
      ...c,
      duplicate: dup,
      selected: !dup
    };
  });

  let bulkSchoolId = "";
  let bulkSchoolRole = "Öğretmen";
  let bulkUnionRole = "Üye";

  const drawPreview = () => {
    const selectedCount = state.pendingImportContacts.filter((c) => c.selected).length;

    els.contactsDialog.innerHTML = `
      <div class="sheet-header">
        <button type="button" class="text-btn" id="ip-cancel">İptal</button>
        <h2 class="sheet-title">Kişileri İçe Aktar (${state.pendingImportContacts.length})</h2>
        <button type="button" class="text-btn" id="ip-select-all">${
          selectedCount === state.pendingImportContacts.length ? "Hiçbiri" : "Tümü"
        }</button>
      </div>
      <div class="sheet-body">
        <div class="field-group">
          <div class="field">
            <label for="ip-school">Seçilenlere Ortak Okul Ata (İsteğe bağlı)</label>
            <select id="ip-school">
              <option value="">Okul Atama (Sonra Seçilir)</option>
              ${state.schools
                .map(
                  (s) =>
                    `<option value="${escapeHTML(s.id)}" ${
                      bulkSchoolId === s.id ? "selected" : ""
                    }>${escapeHTML(s.name)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="field">
            <label for="ip-school-role">Varsayılan Okul Görevi</label>
            <select id="ip-school-role">
              ${SCHOOL_ROLE_PRESETS.filter((r) => r !== "Diğer")
                .map(
                  (r) =>
                    `<option value="${escapeHTML(r)}" ${
                      bulkSchoolRole === r ? "selected" : ""
                    }>${escapeHTML(r)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="field">
            <label for="ip-union-role">Varsayılan Sendika Görevi</label>
            <select id="ip-union-role">
              ${UNION_ROLE_PRESETS.filter((r) => r !== "Diğer")
                .map(
                  (r) =>
                    `<option value="${escapeHTML(r)}" ${
                      bulkUnionRole === r ? "selected" : ""
                    }>${escapeHTML(r)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <div class="card">
          ${state.pendingImportContacts
            .map(
              (c, idx) => `
              <label class="import-item">
                <input type="checkbox" data-import-idx="${idx}" ${c.selected ? "checked" : ""} />
                <div class="row-main">
                  <div class="row-title">
                    <span>${escapeHTML(c.fullName || "İsimsiz Kişi")}</span>
                    ${c.duplicate ? `<span class="badge badge-orange">Mevcut Kayıt</span>` : ""}
                  </div>
                  <div class="row-sub">${escapeHTML(c.phone || "Telefon yok")}${
                c.email ? ` • ${escapeHTML(c.email)}` : ""
              }</div>
                </div>
              </label>
            `
            )
            .join("")}
        </div>

        <button type="button" class="btn btn-primary btn-block" id="ip-confirm" ${
          selectedCount === 0 ? "disabled" : ""
        }>Seçilen ${selectedCount} Kişiyi Üye Olarak Ekle</button>
      </div>
    `;

    document.getElementById("ip-cancel").onclick = () => els.contactsDialog.close();
    document.getElementById("ip-select-all").onclick = () => {
      const target = selectedCount !== state.pendingImportContacts.length;
      state.pendingImportContacts.forEach((c) => {
        c.selected = target;
      });
      drawPreview();
    };
    document.getElementById("ip-school").onchange = (e) => {
      bulkSchoolId = e.target.value;
    };
    document.getElementById("ip-school-role").onchange = (e) => {
      bulkSchoolRole = e.target.value;
    };
    document.getElementById("ip-union-role").onchange = (e) => {
      bulkUnionRole = e.target.value;
    };
    els.contactsDialog.querySelectorAll("[data-import-idx]").forEach((cb) => {
      cb.addEventListener("change", (e) => {
        state.pendingImportContacts[Number(e.target.dataset.importIdx)].selected = e.target.checked;
        drawPreview();
      });
    });

    document.getElementById("ip-confirm").onclick = async () => {
      const chosen = state.pendingImportContacts.filter((c) => c.selected);
      if (chosen.length === 0) return;

      const now = new Date().toISOString();
      const records = chosen.map((c) => ({
        id: generateUUID(),
        firstName: c.firstName || c.fullName || "Üye",
        lastName: c.lastName || "",
        membershipNumber: "",
        branch: "",
        schoolId: bulkSchoolId || null,
        schoolRole: bulkSchoolRole,
        additionalDuties: "",
        unionRole: bulkUnionRole,
        phone: c.phone || "",
        secondaryPhone: c.secondaryPhone || "",
        email: c.email || "",
        address: c.address || "",
        notes: c.notes || "",
        isActive: true,
        approvalStatus: "Aktif",
        membershipDate: null,
        createdAt: now,
        updatedAt: now
      }));

      await db.putMembersBulk(records);
      await reloadData();
      els.contactsDialog.close();
      setTab("members");
      showToast(`${records.length} kişi üye olarak eklendi`);
    };
  };

  drawPreview();
  openSheet(els.contactsDialog);
}

/* =========================== BACKUP & FILE INPUTS =========================== */
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function exportJSONBackup() {
  const payload = buildBackupPayload({
    schools: state.schools,
    members: state.members,
    unionName: state.unionName,
    districtRepresentative: state.districtRepresentative
  });
  downloadFile(
    `bayrampasa-sendika-${todayStamp()}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
  showToast("JSON yedeği indirildi");
}

function exportMembersCSV() {
  const csv = buildMembersCSV({
    members: state.members,
    schoolsById: schoolsMap()
  });
  downloadFile(
    `bayrampasa-sendika-${todayStamp()}-uyeler.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
  showToast("CSV dosyası indirildi");
}

els.vcfFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseVCard(text);
    if (parsed.length === 0) {
      alert("Seçilen vCard (.vcf) dosyasında kişi bilgisi bulunamadı.");
      return;
    }

    if (state.vcfMode === "singleFill" && state.activeMemberFormDraft) {
      applyContactToDraft(parsed[0], state.activeMemberFormDraft);
      els.contactsDialog.close();
      if (singleContactCallback) singleContactCallback();
      showToast(`${parsed[0].fullName} bilgileri dolduruldu`);
    } else {
      openImportPreviewDialog(parsed);
    }
  } catch (err) {
    alert(`vCard dosyası okunamadı: ${err.message}`);
  }
});

els.jsonImportInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const { schoolsToPut, membersToPut, summary } = mergeBackupData({
      existingSchools: state.schools,
      existingMembers: state.members,
      payload
    });

    await db.putSchoolsBulk(schoolsToPut);
    await db.putMembersBulk(membersToPut);
    await reloadData();
    render();
    alert(
      `Geri yükleme tamamlandı:\n• Eklenen okul: ${summary.schoolsAdded}\n• Güncellenen okul: ${summary.schoolsUpdated}\n• Eklenen üye: ${summary.membersAdded}\n• Güncellenen üye: ${summary.membersUpdated}`
    );
  } catch (err) {
    alert(`JSON dosyası okunamadı: ${err.message}`);
  }
});

/* =========================== BOOTSTRAP =========================== */
async function init() {
  for (const btn of els.tabButtons) {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  }

  for (const dialog of allDialogs) {
    dialog?.addEventListener("close", syncModalScrollLock);
    dialog?.addEventListener("cancel", syncModalScrollLock);
  }

  if ("serviceWorker" in navigator) {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register("./sw.js")
      .then((reg) => {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  }

  await db.open();
  await db.seedSchoolsIfNeeded();
  await reloadData();
  render();
}

init().catch((err) => {
  els.main.innerHTML = `<div class="empty-state"><h3>Başlatma Hatası</h3><p>${escapeHTML(
    err.message
  )}</p></div>`;
});
