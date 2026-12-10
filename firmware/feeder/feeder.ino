// Plato Lleno feeder: asks Supabase for work every 2 s and drops one portion per feeding.
// ESP32 Dev Module. LCD1602 over I2C (SDA 21, SCL 22), hobby servo on GPIO 13.
#include <Wire.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <LiquidCrystal_I2C.h>
#include "secrets.h"

// ---------- The portion: adjust these ----------
const int SERVO_CLOSED_DEG = 0;
const int SERVO_OPEN_DEG = 90;
const int SERVO_OPEN_MS = 700;   // how long it stays open: longer = more food
const int SERVO_MOVE_MS = 500;   // time the servo needs to travel

// ---------- Wiring ----------
const int SERVO_PIN = 13;
const int SDA_PIN = 21;
const int SCL_PIN = 22;

// ---------- Timing ----------
const unsigned long POLL_MS = 2000;
const unsigned long WIFI_RETRY_MS = 20000;
const unsigned long LCD_RETRY_MS = 10000;
const unsigned long SCROLL_MS = 350;
const int HTTP_TIMEOUT_MS = 10000;

struct Feeding { String id, pet, donor; };

// ---------- Screen (everything here does nothing when there is no LCD) ----------

LiquidCrystal_I2C *lcd = nullptr;
String rowText[2], rowDrawn[2];

uint8_t findLcd() {
  for (uint8_t a = 0x20; a <= 0x3F; a++) {
    if (a > 0x27 && a < 0x38) continue;  // LCD adapters use 0x20-0x27 or 0x38-0x3F
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) return a;
  }
  return 0;
}

void startLcd() {
  static unsigned long last = 0;
  static bool tried = false;
  if (lcd || (tried && millis() - last < LCD_RETRY_MS)) return;
  tried = true;
  last = millis();
  uint8_t addr = findLcd();
  if (!addr) { Serial.println("no LCD found, carrying on without it"); return; }
  Serial.printf("LCD at 0x%02X\n", addr);
  lcd = new LiquidCrystal_I2C(addr, 16, 2);
  lcd->init();
  lcd->backlight();
  rowDrawn[0] = rowDrawn[1] = "";
}

// Draws both rows, scrolling the ones longer than 16 characters.
void drawLcd() {
  if (!lcd) return;
  for (int row = 0; row < 2; row++) {
    String s = rowText[row];
    if (s.length() > 16) {
      String loopText = s + "   ";
      int at = (millis() / SCROLL_MS) % loopText.length();
      s = (loopText + loopText).substring(at, at + 16);
    }
    while (s.length() < 16) s += ' ';
    if (s == rowDrawn[row]) continue;
    lcd->setCursor(0, row);
    lcd->print(s);
    rowDrawn[row] = s;
  }
}

void show(const String &top, const String &bottom) {
  rowText[0] = top;
  rowText[1] = bottom;
  drawLcd();
}

void wait(unsigned long ms) {
  unsigned long start = millis();
  while (millis() - start < ms) { drawLcd(); delay(20); }
}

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

// ---------- Servo ----------

void servoTo(int deg) {
  const int MIN_US = 500, MAX_US = 2400, PERIOD_US = 20000;
  int us = MIN_US + (long)(MAX_US - MIN_US) * constrain(deg, 0, 180) / 180;
  ledcWrite(SERVO_PIN, (uint32_t)us * 16384 / PERIOD_US);  // 14 bits at 50 Hz
}

void servoOn() {
  if (!ledcAttach(SERVO_PIN, 50, 14)) Serial.println("servo: ledcAttach failed");
}

// No signal while idle, so it neither jitters nor buzzes.
void servoOff() {
  ledcDetach(SERVO_PIN);
  pinMode(SERVO_PIN, OUTPUT);
  digitalWrite(SERVO_PIN, LOW);
}

void dropPortion() {
  servoOn();
  servoTo(SERVO_OPEN_DEG);
  wait(SERVO_MOVE_MS + SERVO_OPEN_MS);
  servoTo(SERVO_CLOSED_DEG);
  wait(SERVO_MOVE_MS);
  servoOff();
}

// ---------- Small JSON reader: [] or [{"key":"text",...}] ----------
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

// True only when the answer holds a feeding.
bool parseFeeding(const String &s, Feeding &f) {
  f = Feeding();
  int brace = s.indexOf('{');
  if (brace < 0) return false;
  unsigned int i = brace + 1;
  while (true) {
    skipSpace(s, i);
    if (i < s.length() && s[i] == ',') { i++; skipSpace(s, i); }
    if (i >= s.length()) return false;
    if (s[i] == '}') return isUuid(f.id);
    String key, value;
    if (!readString(s, i, key)) return false;
    skipSpace(s, i);
    if (i >= s.length() || s[i++] != ':') return false;
    skipSpace(s, i);
    if (i < s.length() && s[i] == '"') {
      if (!readString(s, i, value)) return false;
    } else {
      while (i < s.length() && s[i] != ',' && s[i] != '}') i++;  // null or a number
    }
    if (key == "feeding_id") f.id = value;
    else if (key == "pet_name") f.pet = value;
    else if (key == "donor_name") f.donor = value;
  }
}

// ---------- Supabase ----------

// One connection stays open: a new HTTPS connection takes 3-5 s.
WiFiClientSecure net;
HTTPClient http;

// Returns the HTTP status (negative: no connection).
int callRpc(const char *name, const String &body, String &answer) {
  answer = "";
  if (WiFi.status() != WL_CONNECTED) return -1;
  if (!http.begin(net, String(SUPABASE_URL) + "/rest/v1/rpc/" + name)) return -1;
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  if (code > 0 && code != 204) answer = http.getString();
  http.end();  // with setReuse(true) this keeps the connection open
  if (code < 0) net.stop();
  return code;
}

void complete(const String &id) {
  String body = String("{\"p_token\":\"") + FEEDER_TOKEN + "\",\"p_feeding_id\":\"" + id + "\",\"p_ok\":true}";
  String answer;
  for (int i = 0; i < 5; i++) {
    int code = callRpc("complete_feeding", body, answer);
    Serial.printf("complete_feeding: %d\n", code);
    // 4xx: the database already settled it (e.g. our first try got through), so stop.
    if ((code >= 200 && code < 300) || (code >= 400 && code < 500 && code != 429)) return;
    wait(1500);
  }
}

// ---------- Main ----------

String lastId;  // the last feeding served: never served again
const char *state = "Conectando...";

void handle(const Feeding &f) {
  if (f.id == lastId) { Serial.println("already served, ignoring"); return; }
  lastId = f.id;
  String pet = toAscii(f.pet), donor = toAscii(f.donor);
  if (!pet.length()) pet = "un amigo";
  if (!donor.length()) donor = "Alguien";
  Serial.printf("feeding %s: %s, from %s\n", f.id.c_str(), pet.c_str(), donor.c_str());

  show("Come " + pet + "!", "De: " + donor);
  dropPortion();
  complete(f.id);
  show("Gracias " + donor + "!", pet + " feliz :)");
  wait(3000);
}

void keepWifi() {
  static unsigned long lastTry = 0;
  static bool wasUp = false;
  bool up = WiFi.status() == WL_CONNECTED;
  if (up != wasUp) {
    Serial.printf("wifi %s\n", up ? "up" : "down");
    if (!up) net.stop();
    wasUp = up;
    lastTry = millis();
  }
  if (up) return;
  state = "Sin WiFi...";
  if (millis() - lastTry > WIFI_RETRY_MS) {
    lastTry = millis();
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASS);
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(100000);
  startLcd();
  show("Plato Lleno", state);

  // Close the lid: a reset may have left it open.
  servoOn();
  servoTo(SERVO_CLOSED_DEG);
  wait(SERVO_MOVE_MS);
  servoOff();

  WiFi.persistent(false);  // keep the password out of the saved settings
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);    // quicker answers
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  net.setInsecure();  // hackathon: does not check the site's certificate
  net.setHandshakeTimeout(HTTP_TIMEOUT_MS / 1000);
  http.setReuse(true);
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
}

void loop() {
  static unsigned long lastPoll = 0;
  startLcd();
  keepWifi();

  if (WiFi.status() == WL_CONNECTED && millis() - lastPoll >= POLL_MS) {
    lastPoll = millis();
    String answer;
    int code = callRpc("claim_feeding", String("{\"p_token\":\"") + FEEDER_TOKEN + "\"}", answer);
    state = code == 200 ? "WiFi OK, listo" : "Sin servidor...";
    if (code != 200) Serial.printf("claim_feeding: %d %s\n", code, answer.c_str());
    Feeding f;
    if (code == 200 && parseFeeding(answer, f)) {
      handle(f);
      lastPoll = millis() - POLL_MS;  // there may be a queue
    }
  }
  show("Plato Lleno", state);
  wait(100);
}
