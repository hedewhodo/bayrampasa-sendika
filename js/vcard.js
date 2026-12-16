import { PhoneUtilities } from "./utils.js";

/**
 * Tek satırlık tam adı (örn. "Ahmet Mehmet Yılmaz") Ad ve Soyad olarak ayırır.
 */
export function splitFullName(fullName) {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  const lastName = parts[parts.length - 1];
  const firstName = parts.slice(0, -1).join(" ");
  return { firstName, lastName };
}

/**
 * Quoted-Printable UTF-8 kodlamasını (vCard 2.1 Türkçe karakterler dahil) çözer.
 */
export function decodeQuotedPrintable(input) {
  const cleaned = String(input ?? "").replace(/=\r?\n/g, "");
  const bytes = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "=" && i + 2 < cleaned.length) {
      const hex = cleaned.slice(i + 1, i + 3);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    const utf8 = new TextEncoder().encode(ch);
    for (const b of utf8) {
      bytes.push(b);
    }
  }
  try {
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  } catch {
    return cleaned;
  }
}

function unescapeVCardValue(val) {
  return String(val ?? "")
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

/**
 * Kaçışlı noktalı virgül (\;) dışındaki ';' ayırıcılarına göre böler.
 */
function splitUnescapedSemicolons(val) {
  const result = [];
  let current = "";
  for (let i = 0; i < val.length; i++) {
    if (val[i] === "\\" && i + 1 < val.length && val[i + 1] === ";") {
      current += ";";
      i++;
    } else if (val[i] === ";") {
      result.push(current);
      current = "";
    } else {
      current += val[i];
    }
  }
  result.push(current);
  return result.map((part) => unescapeVCardValue(part).trim());
}

/**
 * RFC 2426 / 6350 satır katlamalarını ve Quoted-Printable devam satırlarını açar.
 */
function unfoldVCardLines(rawText) {
  const normalized = String(rawText ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  const unfolded = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else if (
      unfolded.length > 0 &&
      /ENCODING=QUOTED-PRINTABLE/i.test(unfolded[unfolded.length - 1]) &&
      unfolded[unfolded.length - 1].endsWith("=")
    ) {
      unfolded[unfolded.length - 1] = unfolded[unfolded.length - 1].slice(0, -1) + line;
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

/**
 * .vcf (vCard 2.1 / 3.0 / 4.0) dosya içeriğinden bir veya birden fazla kişiyi ayrıştırır.
 */
export function parseVCard(rawText) {
  const lines = unfoldVCardLines(rawText);
  const contacts = [];
  let current = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      current = {
        firstName: "",
        lastName: "",
        fullName: "",
        tels: [],
        emails: [],
        organization: "",
        title: "",
        address: "",
        notes: ""
      };
      continue;
    }

    if (/^END:VCARD$/i.test(trimmed)) {
      if (current) {
        finalizeContact(current, contacts);
        current = null;
      }
      continue;
    }

    if (!current) continue;

    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) continue;

    const rawKey = line.slice(0, colonIndex);
    let rawValue = line.slice(colonIndex + 1);

    const keyParts = rawKey.split(";");
    const propName = keyParts[0].replace(/^item\d+\./i, "").toUpperCase();
    const isQuotedPrintable = keyParts.some((p) => /ENCODING=QUOTED-PRINTABLE/i.test(p));

    if (isQuotedPrintable) {
      rawValue = decodeQuotedPrintable(rawValue);
    }

    switch (propName) {
      case "N": {
        const parts = splitUnescapedSemicolons(rawValue);
        const family = parts[0] || "";
        const given = parts[1] || "";
        const additional = parts[2] || "";
        current.lastName = family;
        current.firstName = [given, additional].filter(Boolean).join(" ").trim();
        break;
      }
      case "FN": {
        current.fullName = unescapeVCardValue(rawValue).trim();
        break;
      }
      case "TEL": {
        const val = unescapeVCardValue(rawValue).trim();
        if (val) {
          current.tels.push(val);
        }
        break;
      }
      case "EMAIL": {
        const val = unescapeVCardValue(rawValue).trim();
        if (val) {
          current.emails.push(val);
        }
        break;
      }
      case "ORG": {
        const parts = splitUnescapedSemicolons(rawValue).filter(Boolean);
        current.organization = parts.join(" - ");
        break;
      }
      case "TITLE": {
        current.title = unescapeVCardValue(rawValue).trim();
        break;
      }
      case "ADR": {
        const parts = splitUnescapedSemicolons(rawValue).filter(Boolean);
        if (!current.address && parts.length > 0) {
          current.address = parts.join(", ");
        }
        break;
      }
      case "NOTE": {
        current.notes = unescapeVCardValue(rawValue).trim();
        break;
      }
      default:
        break;
    }
  }

  return contacts;
}

function finalizeContact(raw, contacts) {
  let firstName = raw.firstName.trim();
  let lastName = raw.lastName.trim();
  let fullName = raw.fullName.trim();

  if (!firstName && !lastName && fullName) {
    const split = splitFullName(fullName);
    firstName = split.firstName;
    lastName = split.lastName;
  } else if (!fullName) {
    fullName = [firstName, lastName].filter(Boolean).join(" ");
  }

  // Tekil telefon numaralarını sırayla al
  const uniquePhones = [];
  const seenKeys = new Set();
  for (const tel of raw.tels) {
    const key = PhoneUtilities.normalizedCompareKey(tel) || tel;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniquePhones.push(tel);
    }
  }

  const phone = uniquePhones[0] || "";
  const secondaryPhone = uniquePhones[1] || "";
  const email = raw.emails[0] || "";

  if (!fullName && !phone && !email) {
    return;
  }

  contacts.push({
    firstName,
    lastName,
    fullName: fullName || phone || email,
    phone,
    secondaryPhone,
    email,
    organization: raw.organization,
    title: raw.title,
    address: raw.address,
    notes: raw.notes
  });
}

/**
 * Safari Contact Picker API (`navigator.contacts.select`) çıktısını ortak formata çevirir.
 */
export function normalizePickedContacts(pickedList) {
  if (!Array.isArray(pickedList)) return [];

  return pickedList
    .map((item) => {
      const rawName = Array.isArray(item?.name) ? item.name[0] || "" : String(item?.name ?? "");
      const { firstName, lastName } = splitFullName(rawName);
      const rawTels = Array.isArray(item?.tel) ? item.tel.map((t) => String(t).trim()).filter(Boolean) : [];
      const uniquePhones = [];
      const seen = new Set();
      for (const tel of rawTels) {
        const key = PhoneUtilities.normalizedCompareKey(tel) || tel;
        if (!seen.has(key)) {
          seen.add(key);
          uniquePhones.push(tel);
        }
      }
      const rawEmails = Array.isArray(item?.email) ? item.email.map((e) => String(e).trim()).filter(Boolean) : [];

      return {
        firstName,
        lastName,
        fullName: rawName.trim() || uniquePhones[0] || rawEmails[0] || "",
        phone: uniquePhones[0] || "",
        secondaryPhone: uniquePhones[1] || "",
        email: rawEmails[0] || "",
        organization: "",
        title: "",
        address: "",
        notes: ""
      };
    })
    .filter((c) => c.fullName || c.phone || c.email);
}
