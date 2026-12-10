#include "../feeder/logic.h"
#include <cstdio>
#include <vector>

int failed = 0;
void check(const char *name, bool ok) { if (!ok) failed++; printf("%s  %s\n", ok ? "PASS" : "FAIL", name); }

const char *ID = "7508e821-1b92-40a9-a489-5e2024823143";
String row(const char *id, const char *name, const char *donated) {
  return String("{\"shelter_id\":\"") + id + "\",\"name\":\"" + name + "\",\"barrio\":\"\",\"donated\":" + donated + ",\"meals\":3}";
}
struct Gift { String name; long long amount; };
std::vector<Gift> gifts;
void onGift(const String &name, long long amount) { gifts.push_back({name, amount}); }
std::vector<String> homes;
void onHome(const String &name) { homes.push_back(name); }

int main() {
  Feeding f;
  check("no feeding in an empty answer", !parseFeeding("[]", f));
  check("reads a feeding", parseFeeding(String("[{\"feeding_id\":\"") + ID + "\",\"pet_name\":\"Lola\",\"donor_name\":\"Ana\"}]", f) && f.pet == "Lola" && f.donor == "Ana");
  check("a donor name cannot forge fields", parseFeeding(String("[{\"feeding_id\":\"") + ID + "\",\"pet_name\":\"Lola\",\"donor_name\":\"x\\\",\\\"pet_name\\\":\\\"Y\"}]", f) && f.pet == "Lola");
  check("rejects an id that is not a uuid", !parseFeeding("[{\"feeding_id\":\"x\",\"pet_name\":\"L\",\"donor_name\":\"A\"}]", f));
  check("rejects a cut answer", !parseFeeding(String("[{\"feeding_id\":\"") + ID + "\",\"pet_na", f));

  check("drops accents", toAscii("¡Naranjú Ñandú 🐶!") == "Naranju Nandu !");
  check("pesos", pesos(0) == "$0" && pesos(500) == "$500" && pesos(12500) == "$12.500" && pesos(1234567) == "$1.234.567");

  Donations d;
  check("first load only takes note", d.update("[" + row("a", "Uno", "900") + "," + row("b", "Dos", "0") + "]", onGift) && gifts.empty() && d.total == 900);
  d.update("[" + row("b", "Dos", "500") + "," + row("a", "Uno", "900") + "]", onGift);
  check("announces who received and how much", gifts.size() == 1 && gifts[0].name == "Dos" && gifts[0].amount == 500 && d.total == 1400);
  d.update("[" + row("b", "Dos", "500") + "," + row("a", "Uno", "900") + "]", onGift);
  check("announces once", gifts.size() == 1);
  check("a cut or wrong answer changes nothing", !d.update("[" + row("b", "Dos", "900") + ",{\"shel", onGift) && !d.update("{\"message\":\"x\"}", onGift) && !d.update("", onGift) && gifts.size() == 1 && d.total == 1400);
  d.update("[" + row("b", "Dos", "100") + "," + row("a", "Uno", "900") + "]", onGift);
  check("a total that goes down is not a donation", gifts.size() == 1 && d.total == 1000);
  d.update("[" + row("b", "Dos", "100") + "," + row("a", "Uno", "900") + "," + row("c", "Tres", "700") + "]", onGift);
  check("a new shelter counts", gifts.size() == 2 && gifts[1].name == "Tres" && gifts[1].amount == 700);

  Adoptions a;
  check("already adopted pets are not news", a.update("[{\"id\":\"1\",\"name\":\"Nube\"}]", onHome) && homes.empty());
  a.update("[{\"id\":\"2\",\"name\":\"Lola\"},{\"id\":\"1\",\"name\":\"Nube\"}]", onHome);
  check("announces a new adoption", homes.size() == 1 && homes[0] == "Lola");
  check("a wrong answer changes nothing", !a.update("{\"message\":\"x\"}", onHome));
  a.update("[{\"id\":\"2\",\"name\":\"Lola\"},{\"id\":\"1\",\"name\":\"Nube\"}]", onHome);
  check("announces it once", homes.size() == 1);
  Adoptions none;
  none.update("[]", onHome); none.update("[{\"id\":\"9\",\"name\":\"Miel\"}]", onHome);
  check("works when nobody was adopted yet", homes.size() == 2 && homes[1] == "Miel");
  String many = "[";
  for (int i = 0; i < 120; i++) many += (i ? ",{\"id\":\"" : "{\"id\":\"") + std::to_string(i) + "\",\"name\":\"P\"}";
  Adoptions big; big.update(many + "]", onHome); big.update(many + "]", onHome);
  check("too many pets never repeat or overflow", homes.size() == 2);
  printf(failed ? "%d failed\n" : "All good\n", failed);
  return failed != 0;
}
