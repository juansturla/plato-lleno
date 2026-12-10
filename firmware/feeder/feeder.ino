// Plato Lleno feeder: every 2 s it asks Supabase what happened in all the shelters.
// - a feeding: drops one portion
// - a donation, to any shelter: blinks and shows who received it
// - an adoption: a longer blink, and the servo stays still
// ESP32 Dev Module. LCD1602 over I2C (SDA 21, SCL 22), hobby servo on GPIO 13.
#include <Wire.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <LiquidCrystal_I2C.h>
#include <driver/gpio.h>
#include "logic.h"
#include "secrets.h"

struct Color { uint8_t r, g, b; };  // up here: Arduino needs types before any function

// ---------- The portion: adjust these ----------
const int SERVO_CLOSED_DEG = 0;
const int SERVO_OPEN_DEG = 90;
const int SERVO_OPEN_MS = 700;   // how long it stays open: longer = more food
const int SERVO_MOVE_MS = 500;   // time the servo needs to travel

// ---------- Wiring ----------
const int SERVO_PIN = 13;
const int SDA_PIN = 21;
const int SCL_PIN = 22;
const int RED_PIN = 25;    // RGB LED, common cathode: its "-" goes to GND
const int GREEN_PIN = 26;
const int BLUE_PIN = 27;

// ---------- Timing ----------
const unsigned long POLL_MS = 2000;
const unsigned long IDLE_SWAP_MS = 4000;  // idle screen: status, then total donated
const unsigned long WIFI_RETRY_MS = 20000;
const unsigned long LCD_RETRY_MS = 10000;
const unsigned long SCROLL_MS = 350;
const int HTTP_TIMEOUT_MS = 10000;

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

// ---------- RGB LED (harmless when there is none) ----------

const Color OFF = {0, 0, 0}, READY = {0, 0, 12}, NO_WIFI = {30, 0, 0}, FOOD = {0, 255, 0};
const Color GIFT[] = {{255, 90, 0}};  // amber
const Color PARTY[] = {{255, 0, 0}, {255, 120, 0}, {0, 255, 0}, {0, 200, 255}, {0, 0, 255}, {255, 0, 180}};

void startLed() {
  for (int pin : {RED_PIN, GREEN_PIN, BLUE_PIN}) {
    ledcAttach(pin, 5000, 8);
    gpio_set_drive_capability((gpio_num_t)pin, GPIO_DRIVE_CAP_0);  // weakest output: gentler on a bare LED
  }
}

void light(const Color &c) {
  ledcWrite(RED_PIN, c.r);
  ledcWrite(GREEN_PIN, c.g);
  ledcWrite(BLUE_PIN, c.b);
}

// Flashes the LED and the screen's backlight together, cycling through the colors.
void blink(int times, int ms, const Color *colors, int count) {
  for (int i = 0; i < times; i++) {
    light(colors[i % count]);
    if (lcd) lcd->noBacklight();
    wait(ms);
    if (count == 1) light(OFF);
    if (lcd) lcd->backlight();
    wait(ms);
  }
  light(colors[0]);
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

// ---------- Supabase ----------

// One connection stays open: a new HTTPS connection takes 3-5 s.
WiFiClientSecure net;
HTTPClient http;

// Returns the HTTP status (negative: no connection). An empty body means GET.
int callApi(const String &path, const String &body, String &answer) {
  answer = "";
  if (WiFi.status() != WL_CONNECTED) return -1;
  if (!http.begin(net, String(SUPABASE_URL) + "/rest/v1/" + path)) return -1;
  http.addHeader("apikey", SUPABASE_KEY);
  if (body.length()) http.addHeader("Content-Type", "application/json");
  int code = body.length() ? http.POST(body) : http.GET();
  if (code > 0 && code != 204) answer = http.getString();
  http.end();  // with setReuse(true) this keeps the connection open
  if (code < 0) net.stop();
  return code;
}

void complete(const String &id) {
  String body = String("{\"p_token\":\"") + FEEDER_TOKEN + "\",\"p_feeding_id\":\"" + id + "\",\"p_ok\":true}";
  String answer;
  for (int i = 0; i < 5; i++) {
    int code = callApi("rpc/complete_feeding", body, answer);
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

  light(FOOD);
  show("Come " + pet + "!", "De: " + donor);
  dropPortion();
  complete(f.id);
  show("Gracias " + donor + "!", pet + " feliz :)");
  wait(3000);
}

Donations donations;
Adoptions adoptions;

void announceDonation(const String &shelter, long long amount) {
  String name = toAscii(shelter);
  Serial.printf("donation: %s, %s\n", name.c_str(), pesos(amount).c_str());
  show(name.length() ? name : String("Un refugio"), "Recibio " + pesos(amount));
  blink(2, 200, GIFT, 1);
  wait(1500);
}

void announceAdoption(const String &petName) {
  String pet = toAscii(petName);
  if (!pet.length()) pet = "Un amigo";
  Serial.printf("adoption: %s\n", pet.c_str());
  show(pet, "Ya tiene casa!!!");
  blink(8, 250, PARTY, 6);
  wait(3000);
}

void checkNews() {
  String answer;
  if (callApi("rpc/impact_stats", "{}", answer) == 200) donations.update(answer, announceDonation);
  if (callApi("pets?select=id,name&status=eq.adopted&order=id&limit=100", "", answer) == 200) adoptions.update(answer, announceAdoption);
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
  startLed();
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
    checkNews();  // first, so a donation is announced before its food drops
    String answer;
    int code = callApi("rpc/claim_feeding", String("{\"p_token\":\"") + FEEDER_TOKEN + "\"}", answer);
    state = code == 200 ? "WiFi OK, listo" : "Sin servidor...";
    if (code != 200) Serial.printf("claim_feeding: %d %s\n", code, answer.c_str());
    Feeding f;
    if (code == 200 && parseFeeding(answer, f)) {
      handle(f);
      lastPoll = millis() - POLL_MS;  // there may be a queue
    }
  }
  light(WiFi.status() == WL_CONNECTED ? READY : NO_WIFI);
  bool showTotal = donations.total > 0 && (millis() / IDLE_SWAP_MS) % 2;
  show("Plato Lleno", showTotal ? pesos(donations.total) + " donados" : String(state));
  wait(100);
}
