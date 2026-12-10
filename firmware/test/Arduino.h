// Just enough of Arduino's String to test feeder/logic.h on a computer.
#pragma once
#include <cctype>
#include <cstdint>
#include <cstdlib>
#include <string>
struct String : std::string {
  using std::string::string;
  String(const std::string &s = "") : std::string(s) {}
  int indexOf(char c) const { auto p = find(c); return p == npos ? -1 : (int)p; }
  void trim() {
    while (size() && isspace((unsigned char)back())) pop_back();
    while (size() && isspace((unsigned char)front())) erase(0, 1);
  }
};
