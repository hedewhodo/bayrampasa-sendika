const TR_LOCALE = "tr-TR";
const trCollator = new Intl.Collator(TR_LOCALE, { sensitivity: "base" });

export const TurkishText = {
  uppercase(text) {
    return String(text ?? "").toLocaleUpperCase(TR_LOCALE);
  },

  lowercase(text) {
    return String(text ?? "").toLocaleLowerCase(TR_LOCALE);
  },

  folded(text) {
    return String(text ?? "")
      .trim()
      .toLocaleLowerCase(TR_LOCALE)
      .replace(/ı/g, "i")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  },

  matches(query, candidates) {
    const normalizedQuery = this.folded(query);
    if (!normalizedQuery) return true;
    return candidates.some((item) => this.folded(item).includes(normalizedQuery));
  },

  compare(a, b) {
    return trCollator.compare(String(a ?? ""), String(b ?? ""));
  },

  initials(firstName, lastName) {
    const first = Array.from(String(firstName ?? "").trim())[0] || "";
    const last = Array.from(String(lastName ?? "").trim())[0] || "";
    const combined = this.uppercase(first) + this.uppercase(last);
    return combined || "?";
  }
};

export const PhoneUtilities = {
  sanitizedDigitsAndPlus(raw) {
    const str = String(raw ?? "");
    let result = "";
    for (const ch of str) {
      if (ch >= "0" && ch <= "9") {
        result += ch;
      } else if (ch === "+" && result.length === 0) {
        result += "+";
      }
    }
    return result;
  },

  digitsOnly(raw) {
    return String(raw ?? "").replace(/\D/g, "");
  },

  /**
   * Aynı kişiyi telefon numarasından eşleştirmek için son 10 haneyi normalize eder.
   */
  normalizedCompareKey(raw) {
    let digits = this.digitsOnly(raw);
    if (!digits) return "";
    if (digits.startsWith("00")) {
      digits = digits.slice(2);
    }
    if (digits.startsWith("90") && digits.length === 12) {
      return digits.slice(2);
    }
    if (digits.startsWith("0") && digits.length === 11) {
      return digits.slice(1);
    }
    return digits;
  },

  telURL(raw) {
    const cleaned = this.sanitizedDigitsAndPlus(raw);
    if (!/\d/.test(cleaned)) return null;
    return `tel:${cleaned}`;
  },

  smsURL(raw) {
    const cleaned = this.sanitizedDigitsAndPlus(raw);
    if (!/\d/.test(cleaned)) return null;
    return `sms:${cleaned}`;
  },

  whatsAppURL(raw) {
    let digits = this.digitsOnly(raw);
    if (!digits) return null;

    if (digits.startsWith("00")) {
      digits = digits.slice(2);
    } else if (digits.startsWith("0") && digits.length === 11) {
      digits = "90" + digits.slice(1);
    } else if (digits.length === 10 && digits.startsWith("5")) {
      digits = "90" + digits;
    }

    if (digits.length < 10) return null;
    return `https://wa.me/${digits}`;
  },

  emailURL(raw) {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed.includes("@")) return null;
    return `mailto:${encodeURIComponent(trimmed)}`;
  }
};

export function generateUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatDateTR(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(TR_LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

export function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isWorkplaceRepRole(unionRole) {
  return TurkishText.folded(unionRole).includes("isyeri temsilci");
}

export function isUnionOfficerRole(unionRole) {
  const trimmed = String(unionRole ?? "").trim();
  if (!trimmed) return false;
  return TurkishText.folded(trimmed) !== "uye";
}

export function fullNameOf(member) {
  return [String(member?.firstName ?? "").trim(), String(member?.lastName ?? "").trim()]
    .filter(Boolean)
    .join(" ");
}
