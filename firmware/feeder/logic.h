// Everything that doesn't touch the hardware. Tested on a computer: see ../README.md.
#pragma once
#include <Arduino.h>
#include <stdio.h>
#include <string.h>

struct Feeding { String id, pet, donor; };

// The LCD has no accents or emoji: á -> a, ñ -> n, and anything unknown is dropped.
String toAscii(const String &in) {
  static const char *LATIN1 =  // U+00C0 to U+00FF
    "AAAAAAACEEEEIIIIDNOOOOOxOUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty";
  String out;
  for (unsigned int i = 0; i < in.length();) {
    uint8_t c = in[i];
    int extra = c < 0x80 ? 0 : (c >> 5) == 6 ? 1 : (c >> 4) == 14 ? 2 : (c >> 3) == 30 ? 3 : 0;
    uint32_t cp = extra == 0 ? c : c & (0x3F >> extra);
    i++;
    for (; extra > 0 && i < in.length() && (in[i] & 0xC0) == 0x80; extra--, i++) cp = (cp << 6) | (in[i] & 0x3F);
    if (cp == '\\') out += '/';        // these two look different on this LCD
    else if (cp == '~') out += '-';
    else if (cp >= 32 && cp < 127) out += (char)cp;
    else if (cp >= 0xC0 && cp <= 0xFF) out += LATIN1[cp - 0xC0];
  }
  out.trim();
  return out;
}

// 12500 -> $12.500
String pesos(long long n) {
  char digits[24];
  snprintf(digits, sizeof digits, "%lld", n);
  String out = "$";
  for (int i = 0, len = strlen(digits); i < len; i++) {
    if (i && (len - i) % 3 == 0) out += '.';
    out += digits[i];
  }
  return out;
}

// ---------- Small JSON reader: a list of flat objects ----------
// donor_name is whatever a stranger typed, so strings are read one character at a time.

void addUtf8(String &out, uint32_t cp) {
  if (cp < 0x80) out += (char)cp;
  else if (cp < 0x800) { out += (char)(0xC0 | cp >> 6); out += (char)(0x80 | (cp & 0x3F)); }
  else { out += (char)(0xE0 | cp >> 12); out += (char)(0x80 | (cp >> 6 & 0x3F)); out += (char)(0x80 | (cp & 0x3F)); }
}

bool readString(const String &s, unsigned int &i, String &out) {
  out = "";
  if (i >= s.length() || s[i] != '"') return false;
  for (i++; i < s.length(); i++) {
    char c = s[i];
    if (c == '"') { i++; return true; }
    if (c != '\\') { out += c; continue; }
    if (++i >= s.length()) return false;
    switch (s[i]) {
      case 'n': case 'r': case 't': case 'b': case 'f': out += ' '; break;
      case 'u': {
        if (i + 4 >= s.length()) return false;
        uint32_t cp = 0;
        for (int k = 1; k <= 4; k++) {
          char h = s[i + k];
          if (!isxdigit((unsigned char)h)) return false;
          cp = cp * 16 + (h <= '9' ? h - '0' : (h | 32) - 'a' + 10);
        }
        i += 4;
        if (cp) addUtf8(out, cp);
        break;
      }
      default: out += s[i];  // \" \\ \/
    }
  }
  return false;
}

void skipSpace(const String &s, unsigned int &i) {
  while (i < s.length() && isspace((unsigned char)s[i])) i++;
}

bool isUuid(const String &s) {
  if (s.length() != 36) return false;
  for (char c : s) if (!isxdigit((unsigned char)c) && c != '-') return false;
  return true;
}

// Reads one {...} starting at i, and hands each key and value to `field`. Numbers arrive as text.
template <class F> bool readObject(const String &s, unsigned int &i, F field) {
  if (i >= s.length() || s[i] != '{') return false;
  i++;
  while (true) {
    skipSpace(s, i);
    if (i < s.length() && s[i] == ',') { i++; skipSpace(s, i); }
    if (i >= s.length()) return false;
    if (s[i] == '}') { i++; return true; }
    String key, value;
    if (!readString(s, i, key)) return false;
    skipSpace(s, i);
    if (i >= s.length() || s[i++] != ':') return false;
    skipSpace(s, i);
    if (i < s.length() && s[i] == '"') {
      if (!readString(s, i, value)) return false;
    } else {
      while (i < s.length() && s[i] != ',' && s[i] != '}') value += s[i++];  // null or a number
    }
    field(key, value);
  }
}

// Calls `field(index, key, value)` for a whole [...]. False if the answer is cut short or is not a list.
template <class F> bool readList(const String &s, F field) {
  unsigned int i = 0;
  skipSpace(s, i);
  if (i >= s.length() || s[i++] != '[') return false;
  for (int n = 0;; n++) {
    skipSpace(s, i);
    if (i < s.length() && s[i] == ',') { i++; skipSpace(s, i); }
    if (i >= s.length()) return false;
    if (s[i] == ']') return true;
    if (!readObject(s, i, [&](const String &key, const String &value) { field(n, key, value); })) return false;
  }
}

// True only when the answer holds a feeding.
bool parseFeeding(const String &s, Feeding &f) {
  f = Feeding();
  bool ok = readList(s, [&](int, const String &key, const String &value) {
    if (key == "feeding_id") f.id = value;
    else if (key == "pet_name") f.pet = value;
    else if (key == "donor_name") f.donor = value;
  });
  return ok && isUuid(f.id);
}

// ---------- What changed since last time ----------
// The first answer is only noted down, so turning the board on never announces old news.

const int MAX_SHELTERS = 32, MAX_ADOPTED = 100;

// Watches each shelter's total (impact_stats), and calls `onGift(shelter, amount)` when one grows.
struct Donations {
  long long total = 0;

  template <class F> bool update(const String &json, F onGift) {
    struct Row { String id, name; long long donated = 0; };
    static Row rows[MAX_SHELTERS];
    for (Row &r : rows) r = Row();
    int n = 0;
    if (!readList(json, [&](int i, const String &key, const String &value) {
      if (i >= MAX_SHELTERS) return;
      n = i + 1;
      if (key == "shelter_id") rows[i].id = value;
      else if (key == "name") rows[i].name = value;
      else if (key == "donated") rows[i].donated = atoll(value.c_str());
    })) return false;

    long long sum = 0, before[MAX_SHELTERS];
    for (int i = 0; i < n; i++) {
      before[i] = 0;
      for (int k = 0; k < count; k++) if (ids[k] == rows[i].id) before[i] = known[k];
    }
    for (int i = 0; i < n; i++) { ids[i] = rows[i].id; known[i] = rows[i].donated; sum += known[i]; }
    count = n;
    total = sum;
    bool first = !ready;
    ready = true;
    if (!first) for (int i = 0; i < n; i++) if (rows[i].donated > before[i]) onGift(rows[i].name, rows[i].donated - before[i]);
    return true;
  }

private:
  bool ready = false;
  int count = 0;
  String ids[MAX_SHELTERS];
  long long known[MAX_SHELTERS];
};

// Watches the list of adopted pets, and calls `onHome(pet)` for each new one.
struct Adoptions {
  template <class F> bool update(const String &json, F onHome) {
    struct Row { String id, name; };
    static Row rows[MAX_ADOPTED];
    for (Row &r : rows) r = Row();
    int n = 0;
    if (!readList(json, [&](int i, const String &key, const String &value) {
      if (i >= MAX_ADOPTED) return;
      n = i + 1;
      if (key == "id") rows[i].id = value;
      else if (key == "name") rows[i].name = value;
    })) return false;

    bool isNew[MAX_ADOPTED];
    for (int i = 0; i < n; i++) {
      isNew[i] = ready;
      for (int k = 0; k < count; k++) if (ids[k] == rows[i].id) isNew[i] = false;
    }
    for (int i = 0; i < n; i++) ids[i] = rows[i].id;
    count = n;
    ready = true;
    for (int i = 0; i < n; i++) if (isNew[i]) onHome(rows[i].name);
    return true;
  }

private:
  bool ready = false;
  int count = 0;
  String ids[MAX_ADOPTED];
};
