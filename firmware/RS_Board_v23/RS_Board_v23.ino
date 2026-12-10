/*
  Rainbow Stick 基板プログラム  v2.3  (2026-12-09)

  v2.3：製品版基板 RS-MB v1.1（ESP32-C3＋DRV8833）のピンに合わせた（AIN2=IO1, AIN1=IO0, LED=IO10）。
        動きと命令は v2.1 と同じ。回転が逆に見えたら PIN_A と PIN_B を入れ替える。※コンパイル未確認
  基板 : ESP32 IoT開発ボード（今の試作基板）／ 製品版の ESP32-C3 基板（ピン番号は下で切り替え）
  モーター : RE-260RA-2670 ＋ フィルム（モーター1個）
  データは20msごとに1バイト（＋右 −左 0電気オフ）。

  v2.0 からの変更（モーターのノイズ・電源の落ち込みをプログラムで軽くする。命令は v2.0 と同じ）
    a. 出力を上げる時は約15msかけて上げる（いきなり全開にしない＝突入電流と電源の落ち込みを減らす）。
       下げる・切るのは今まで通りすぐ（リズムを刻む「電気を切る」動きはそのまま）
    b. 向きを変える時は、一度電気を切ってから最低20ms待つ（v2.0 までは切った直後に反対向きへ入れていた）
    c. 前回の再起動の原因が「電圧の低下（BROWNOUT）」の時は、出力の上限を85%に下げて動かす（V の返事に LIM=85）。
       アプリから「電源を入れた」状態で起動し直せば元に戻る
    d. USBが切れても、再生中の振付は基板の中で最後まで続ける（v2.0 と同じ。Bluetoothで直接つないで動かしていた時だけ、安全のため止める）

  v1.0 → v2.0 の変更（複数台で一斉に動かすための準備。1台で使う時の動きは v1.0 と同じ）
    1. 振付の保存：受け取った振付を、電源を切っても消えない場所に保存できる（0〜15番、16曲まで）
    2. グループ：アプリから「グループの番号・鍵・基板の番号」を登録できる
    3. 一斉の合図を聞く：つながっていない間、同じグループの合図（Bluetoothで周りに流れる）だけに反応して、
       保存してある振付を同じ時刻に動かす。合図には鍵で作った印が付いていて、ほかのグループや、いたずらには反応しない
    4. 親機：アプリ（PC・スマホ）とつながった基板が、ほかの基板へ合図を流す。どの基板も親機になれる
    5. プログラムの更新：USB・Bluetoothのどちらからでも、アプリから新しいプログラムを送って書き換えられる（OTA）
    6. 型の番号：V の返事に、合図の型（P2）・基板の番号（ID）・グループを入れる

  命令（Bluetooth・USB 共通）  ※v1.0 の命令はそのまま
    L＋長さ2＋データ        = 振付を受け取る（作業用の場所へ）→ "OK 長さ 合計" / "NG"
    Y                       = すぐに最初から再生 → "PLAY"
    A＋時刻4＋位置4          = 指定の時刻（基板の時計 ms）に、指定の位置（コマ）として再生 → "ARM"
    S                       = 止める → "STOP"
    T                       = 基板の時計 → "T 時刻"
    V                       = "READY v2.0 原因 P2 ID=xxxxxx G=xxxxxxxx N=番号"（グループ無しは G=- N=0）
    --- v2.0 で追加 ---
    G＋グループ番号4＋鍵16＋基板の番号1 = グループに登録 → "GROUP xxxxxxxx 番号"
    g                       = グループから外す → "GROUP -"
    K＋場所1                 = 作業用の振付を、場所（0〜15）に保存 → "SAVED 場所 長さ 合計" / "NG"
    k＋場所1                 = 場所の振付を消す → "DELETED 場所"
    Q＋場所1                 = 場所の振付を作業用へ読み出す → "OK 長さ 合計" / "NG"
    I                       = 保存してある振付の一覧 → "SLOTS 場所:長さ:合計 ..."
    B＋時刻4＋位置4＋場所1    = 親機として：A と同じように自分も動き、グループ全体へ「場所の振付を同じ時刻に」の合図を流す → "ARM" "BCAST"
    X                       = 親機として：自分も止め、グループ全体へ止める合図を流す → "STOP"
    U＋大きさ4＋MD5 16        = プログラムの更新を始める → "UPDATE READY"。続けて大きさ分のデータ → "UPDATE OK"（自動で再起動）/ "UPDATE NG 理由"

  一斉の合図（Bluetoothのアドバタイズ、メーカーデータ 0xFFFF の後ろ22バイト）
    'R''S' 型(2) グループ4 通し番号4 命令1 中身6 印4
    命令 'A'：場所1・位置3・あと何msでその位置か2（符号付き） ／ 命令 'S'：止める
    印 = HMAC-SHA256(鍵, 前の18バイト) の先頭4バイト

  書き込みの設定 : ツール → Partition Scheme → 「Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)」
    ※v1.0（Huge APP）から変える。最初の1回だけUSBで書き込む。以後はアプリから更新できる
*/
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEScan.h>
#include <BLEAdvertisedDevice.h>
#include <BLE2902.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <Update.h>
#include "mbedtls/md.h"
#include "freertos/FreeRTOS.h"
#include "freertos/stream_buffer.h"
#include "esp_system.h"
#include "esp_mac.h"

#define FW_VERSION   "v2.3"
#define PROTO        2
#define SERVICE_UUID "6f5a0001-52b7-4c7e-9a34-1d2e3c4b5a60"
#define RX_UUID      "6f5a0002-52b7-4c7e-9a34-1d2e3c4b5a60"
#define TX_UUID      "6f5a0003-52b7-4c7e-9a34-1d2e3c4b5a60"

#if CONFIG_IDF_TARGET_ESP32C3
const int PIN_A = 1, PIN_B = 0, PIN_LED = 10;     // 製品版基板 RS-MB v1.1（ESP32-C3＋DRV8833）：AIN2=IO1, AIN1=IO0, LED=IO10, nFAULT=IO6（入力・LOWで異常）
// ※回転の向きが今の試作基板と逆に見えたら、PIN_A と PIN_B の数字を入れ替えるだけで直ります
#else
const int PIN_A = 14, PIN_B = 15, PIN_LED = 4;    // 今の試作基板（ESP32 IoT開発ボード）
#endif
const int MAX_DUTY = 60;        // 上限（約36%）
const int RAMP_PER_MS = 4;      // a. 出力を上げる速さ（1msあたり。0→60 を約15ms）
const int DEAD_MS = 20;         // b. 向きを変える時に電気を切っておく時間
int limitPct = 100;             // c. 電圧の低下で再起動した時は 85
const int FRAME_MS = 20;
const int MAX_FRAMES = 30000;   // 10分
const int SLOTS = 16;
const unsigned long RX_TIMEOUT_MS = 3000;

int8_t data[MAX_FRAMES];
int nFrames = 0;
int curSlot = -1;               // 作業用の振付が、どの場所から読んだものか（-1：アプリから受け取ったもの）
bool playing = false;
bool armed = false;
unsigned long t0 = 0;           // 位置0に当たる基板の時刻
unsigned long startAt = 0;
int curVal = 0;

StreamBufferHandle_t rxBuf;
BLECharacteristic* txChar = nullptr;
BLEAdvertising* adv = nullptr;
BLEScan* scan = nullptr;
volatile bool bleConnected = false;
volatile bool bleLost = false;
Preferences prefs;
bool fsOk = false;

// ---- グループ ----
bool grpOn = false;
uint8_t grpId[4], grpKey[16];
uint8_t boardNo = 0;
char devId[8];                  // 基板ごとの番号（MACの下3バイト）

// ---------- モーター ----------
void pwmOut(int pin, int d) { ledcWrite(pin, d); }
// 実際に出す値（すぐ反映）
void out(int v) {
  v = constrain(v, -MAX_DUTY, MAX_DUTY);
  if (v > 0)      { pwmOut(PIN_A, 255); pwmOut(PIN_B, 255 - v); }
  else if (v < 0) { pwmOut(PIN_B, 255); pwmOut(PIN_A, 255 + v); }
  else            { pwmOut(PIN_A, 0);   pwmOut(PIN_B, 0); }
  curVal = v;
  digitalWrite(PIN_LED, v != 0);
}
// 目標の値（振付のコマ）。出し方は driveTick() が決める
int target = 0;
int lastDir = 0;                // 最後に電気を入れていた向き
unsigned long zeroAt = 0;       // 電気を切った時刻
unsigned long lastTick = 0;
void setTarget(int v) { target = constrain(v * limitPct / 100, -MAX_DUTY, MAX_DUTY); }
void driveTick() {
  unsigned long now = millis();
  unsigned long el = now - lastTick; lastTick = now;
  if (target == curVal) return;
  int ts = (target > 0) - (target < 0), cs = (curVal > 0) - (curVal < 0);
  // 下げる・切る：すぐ（リズムの「電気を切る」はそのまま）
  if (ts == 0 || (ts == cs && abs(target) < abs(curVal))) {
    if (ts == 0 && curVal != 0) { lastDir = cs; zeroAt = now; }
    out(target); return;
  }
  // 向きが逆：まず切る
  if (cs != 0 && ts != cs) { lastDir = cs; zeroAt = now; out(0); return; }
  // 切ってから反対向きに入れる時は DEAD_MS 待つ
  if (curVal == 0 && lastDir != 0 && ts != lastDir && now - zeroAt < (unsigned long)DEAD_MS) return;
  // 上げる：少しずつ
  int step = max(1, (int)min(el, 50UL) * RAMP_PER_MS);
  int mag = min(abs(target), abs(curVal) + step);
  out(ts * mag);
}
void stopAll() { playing = false; armed = false; target = 0; if (curVal != 0) { lastDir = (curVal > 0) ? 1 : -1; zeroAt = millis(); } out(0); }

// ---------- 返事 ----------
void say(const char* s) {
  Serial.println(s);
  if (bleConnected && txChar) { txChar->setValue((uint8_t*)s, strlen(s)); txChar->notify(); }
}
const char* resetReason() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:  return "POWERON";
    case ESP_RST_SW:       return "SOFTWARE";
    case ESP_RST_PANIC:    return "PANIC";
    case ESP_RST_INT_WDT: case ESP_RST_TASK_WDT: case ESP_RST_WDT: return "WATCHDOG";
    case ESP_RST_BROWNOUT: return "BROWNOUT";
    case ESP_RST_EXT:      return "RESET";
    default:               return "OTHER";
  }
}
void hex8(char* o, const uint8_t* b) { sprintf(o, "%02x%02x%02x%02x", b[0], b[1], b[2], b[3]); }
void sayReady() {
  char line[96], g[9] = "-";
  if (grpOn) hex8(g, grpId);
  snprintf(line, sizeof line, "READY " FW_VERSION " %s P%d ID=%s G=%s N=%d LIM=%d", resetReason(), PROTO, devId, g, grpOn ? boardNo : 0, limitPct);
  say(line);
}

// ---------- 振付の保存（LittleFS） ----------
String slotPath(int s) { return String("/s") + s + ".bin"; }
long sumOf(const int8_t* d, int n) { long s = 0; for (int i = 0; i < n; i++) s += (uint8_t)d[i]; return s; }
bool saveSlot(int s) {
  if (!fsOk || s < 0 || s >= SLOTS || nFrames <= 0) return false;
  File f = LittleFS.open(slotPath(s), "w");
  if (!f) return false;
  size_t w = f.write((const uint8_t*)data, nFrames);
  f.close();
  if (w != (size_t)nFrames) { LittleFS.remove(slotPath(s)); return false; }
  curSlot = s;
  return true;
}
bool loadSlot(int s) {
  if (!fsOk || s < 0 || s >= SLOTS) return false;
  File f = LittleFS.open(slotPath(s), "r");
  if (!f) return false;
  int n = f.size();
  if (n <= 0 || n > MAX_FRAMES) { f.close(); return false; }
  int r = f.read((uint8_t*)data, n);
  f.close();
  if (r != n) { nFrames = 0; curSlot = -1; return false; }
  nFrames = n; curSlot = s;
  return true;
}
void listSlots() {
  String s = "SLOTS";
  for (int i = 0; i < SLOTS && fsOk; i++) {
    File f = LittleFS.open(slotPath(i), "r");
    if (!f) continue;
    int n = f.size(); long sum = 0; uint8_t b[256]; int r;
    while ((r = f.read(b, sizeof b)) > 0) for (int j = 0; j < r; j++) sum += b[j];
    f.close();
    s += " "; s += i; s += ":"; s += n; s += ":"; s += sum;
  }
  say(s.c_str());
}

// ---------- グループ（Preferences） ----------
void loadGroup() {
  prefs.begin("rs", true);
  grpOn = prefs.getBool("gon", false);
  if (grpOn) { prefs.getBytes("gid", grpId, 4); prefs.getBytes("gkey", grpKey, 16); boardNo = prefs.getUChar("gno", 0); }
  prefs.end();
}
void saveGroup(bool on) {
  prefs.begin("rs", false);
  prefs.putBool("gon", on);
  if (on) { prefs.putBytes("gid", grpId, 4); prefs.putBytes("gkey", grpKey, 16); prefs.putUChar("gno", boardNo); }
  prefs.end();
  grpOn = on;
}
uint32_t nextSeqBase() {   // 親機の通し番号：起動ごとに大きく進めて、前より小さくならないようにする
  prefs.begin("rs", false);
  uint32_t s = prefs.getULong("seq", 0) + 100000;
  prefs.putULong("seq", s);
  prefs.end();
  return s;
}

// ---------- 合図の印 ----------
void sign(const uint8_t* msg, size_t n, uint8_t out4[4]) {
  uint8_t h[32];
  const mbedtls_md_info_t* info = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  mbedtls_md_hmac(info, grpKey, 16, msg, n, h);
  memcpy(out4, h, 4);
}

// ---------- 親機：合図を流す ----------
bool bcastOn = false;           // 合図を流している
int bcastSlot = 0;
uint32_t seqNo = 0;
unsigned long bcastUntil = 0;   // 止める合図を流し終える時刻
char bcastCmd = 0;
unsigned long lastBcast = 0;

void setNormalAdv() {
  adv->stop();
  BLEAdvertisementData d, r;
  d.setFlags(0x06);
  d.setCompleteServices(BLEUUID(SERVICE_UUID));
  r.setName("RainbowStick");
  adv->setAdvertisementData(d);
  adv->setScanResponseData(r);
  adv->setMinInterval(0x20); adv->setMaxInterval(0x40);
  adv->start();
}
void putPacket(char cmd, int slot, long frame, int ms) {
  uint8_t p[22];
  p[0] = 'R'; p[1] = 'S'; p[2] = PROTO;
  memcpy(p + 3, grpId, 4);
  uint32_t s = ++seqNo;
  p[7] = s; p[8] = s >> 8; p[9] = s >> 16; p[10] = s >> 24;
  p[11] = cmd;
  p[12] = slot; p[13] = frame; p[14] = frame >> 8; p[15] = frame >> 16;
  int16_t m = (int16_t)constrain(ms, -32768, 32767);
  p[16] = m; p[17] = m >> 8;
  sign(p, 18, p + 18);
  String md; md.reserve(24);
  md += (char)0xFF; md += (char)0xFF;
  for (int i = 0; i < 22; i++) md += (char)p[i];
  BLEAdvertisementData d;
  d.setFlags(0x06);
  d.setManufacturerData(md);
  adv->setAdvertisementData(d);      // 流している最中でも中身だけ差し替わる
}
void bcastTick() {
  if (!bcastOn || !grpOn) return;
  unsigned long now = millis();
  if (now - lastBcast < 25) return;  // 25msごとに「その時点の残り時間」で作り直す（古い中身が流れ続けないように）
  lastBcast = now;
  if (bcastCmd == 'S') {
    putPacket('S', 0, 0, 0);
    if ((long)(now - bcastUntil) >= 0) { bcastOn = false; setNormalAdv(); }
    return;
  }
  if (!playing && !armed) { bcastOn = false; setNormalAdv(); return; }
  // 60ms 後の位置を知らせる（少し先の位置にすると、受け取る側が「あと何ms」を正しく使える）
  long target = (long)(now + 60 - t0);
  long fr = target >= 0 ? target / FRAME_MS + 1 : 0;
  long ms = (long)(t0 + fr * FRAME_MS - now);
  if (playing && fr >= nFrames) { bcastOn = false; setNormalAdv(); return; }
  putPacket('A', bcastSlot, fr, (int)ms);
}
void startBcast(char cmd, int slot) {
  if (!grpOn) return;
  bcastCmd = cmd; bcastSlot = slot; bcastOn = true; lastBcast = 0;
  if (cmd == 'S') bcastUntil = millis() + 1500;
  adv->stop();
  adv->setMinInterval(0x20); adv->setMaxInterval(0x20);   // 20ms ごと
  bcastTick();
  adv->start();
}

// ---------- 子機：合図を聞く ----------
volatile bool pktNew = false;
uint8_t pkt[22];
unsigned long pktAt = 0;
portMUX_TYPE pktMux = portMUX_INITIALIZER_UNLOCKED;
uint32_t lastSeq = 0;
long bestT0 = 0; bool bestOk = false; unsigned long bestAt = 0;   // 一番早く届いた見積もり（遅れて届いた分は捨てる）
long startFrame = 0;

class ScanCb : public BLEAdvertisedDeviceCallbacks {
  void onResult(BLEAdvertisedDevice d) override {
    if (!d.haveManufacturerData()) return;
    String m = d.getManufacturerData();
    if (m.length() != 24 || (uint8_t)m[0] != 0xFF || (uint8_t)m[1] != 0xFF || m[2] != 'R' || m[3] != 'S') return;
    portENTER_CRITICAL(&pktMux);
    memcpy(pkt, m.c_str() + 2, 22);
    pktAt = millis();
    pktNew = true;
    portEXIT_CRITICAL(&pktMux);
  }
};
bool scanning = false;
void scanDone(BLEScanResults) { scanning = false; }
void scanCtl() {
  bool want = grpOn && !bleConnected && !bcastOn && !Update.isRunning();
  if (want && !scanning) { scanning = scan->start(0, scanDone, false); }
  else if (!want && scanning) { scan->stop(); scanning = false; }
  static unsigned long lc = 0;
  if (scanning && millis() - lc > 5000) { lc = millis(); scan->clearResults(); }
}
void handlePacket() {
  if (!pktNew) return;
  uint8_t p[22]; unsigned long at;
  portENTER_CRITICAL(&pktMux); memcpy(p, pkt, 22); at = pktAt; pktNew = false; portEXIT_CRITICAL(&pktMux);
  if (!grpOn || p[2] != PROTO || memcmp(p + 3, grpId, 4) != 0) return;
  uint8_t mac[4]; sign(p, 18, mac);
  if (memcmp(mac, p + 18, 4) != 0) return;                 // 鍵が違う・中身が壊れている
  uint32_t s = p[7] | (p[8] << 8) | (p[9] << 16) | ((uint32_t)p[10] << 24);
  if (lastSeq && s <= lastSeq) return;                      // 古い合図（同じものの流し直し）
  lastSeq = s;
  if (p[11] == 'S') { if (playing || armed) { stopAll(); say("STOP"); } bestOk = false; return; }
  if (p[11] != 'A') return;
  int slot = p[12];
  long fr = p[13] | (p[14] << 8) | ((long)p[15] << 16);
  int16_t ms = (int16_t)(p[16] | (p[17] << 8));
  if (slot != curSlot && !loadSlot(slot)) return;           // その場所に振付が無い基板は動かない
  long est = (long)at + ms - fr * FRAME_MS;                 // この合図から見た「位置0の時刻」
  if (!playing && !armed) {
    if ((long)(millis() - (unsigned long)est) >= (long)nFrames * FRAME_MS) return;   // もう終わっている
    t0 = (unsigned long)est; bestT0 = est; bestOk = true; bestAt = at;
    startFrame = fr;
    startAt = t0 + (unsigned long)startFrame * FRAME_MS;
    if ((long)(millis() - startAt) >= 0) { armed = false; playing = true; say("PLAY"); }   // 途中から加わる
    else armed = true;
    return;
  }
  // 動き出す前・再生中：合図は届くのが遅れることはあっても早まることはないので、一番早い見積もりが一番正しい。
  // ただし、しばらく前の見積もりより 40ms 以上遅い見積もりが続く時は（時計のずれなど）そちらへ直す
  bool earlier = est < bestT0 - 1;
  bool stale = est > bestT0 + 40 && (long)(at - bestAt) > 2000;
  if (earlier || stale) {
    bestT0 = est; bestAt = at;
    t0 = (unsigned long)est;
    if (armed) startAt = t0 + (unsigned long)startFrame * FRAME_MS;
  } else if (est <= bestT0 + 40) bestAt = at;               // 今の見積もりが正しいことの確認
}

// ---------- プログラムの更新 ----------
uint32_t otaSize = 0, otaGot = 0;
char otaMd5[33];

// ---------- 命令の読み取り（USBとBluetoothで共通） ----------
enum { ST_CMD, ST_LEN, ST_DATA, ST_ARGS, ST_GRP, ST_SLOT, ST_BARGS, ST_OTAHDR, ST_OTA };
int st = ST_CMD, got = 0, want = 0;
char slotCmd = 0;
uint8_t hdr[24];
unsigned long lastRx = 0;

unsigned long u32(const uint8_t* b) { return b[0] | (b[1] << 8) | (b[2] << 16) | ((unsigned long)b[3] << 24); }
void armAt(unsigned long at, unsigned long fr) {
  t0 = at - fr * FRAME_MS; startAt = at;
  if (!playing) armed = true;
}

void feed(uint8_t c) {
  lastRx = millis();
  char line[64];
  switch (st) {
    case ST_CMD:
      if (c == 'L') { stopAll(); nFrames = 0; curSlot = -1; st = ST_LEN; got = 0; }
      else if (c == 'A') { st = ST_ARGS; got = 0; }
      else if (c == 'B') { st = ST_BARGS; got = 0; }
      else if (c == 'Y') { if (nFrames > 0) { t0 = millis(); armed = false; playing = true; say("PLAY"); } }
      else if (c == 'S') { stopAll(); say("STOP"); }
      else if (c == 'X') { stopAll(); startBcast('S', 0); say("STOP"); }
      else if (c == 'T') { snprintf(line, sizeof line, "T %lu", millis()); say(line); }
      else if (c == 'V') sayReady();
      else if (c == 'G') { st = ST_GRP; got = 0; }
      else if (c == 'g') { saveGroup(false); say("GROUP -"); }
      else if (c == 'K' || c == 'k' || c == 'Q') { slotCmd = c; st = ST_SLOT; }
      else if (c == 'I') listSlots();
      else if (c == 'U') { st = ST_OTAHDR; got = 0; }
      break;
    case ST_LEN:
      hdr[got++] = c;
      if (got == 2) {
        want = hdr[0] | (hdr[1] << 8); got = 0;
        if (want > 0 && want <= MAX_FRAMES) st = ST_DATA; else { st = ST_CMD; say("NG"); }
      }
      break;
    case ST_DATA:
      data[got++] = (int8_t)c;
      if (got == want) {
        nFrames = want;
        snprintf(line, sizeof line, "OK %d %ld", want, sumOf(data, want));
        st = ST_CMD; say(line);
      }
      break;
    case ST_ARGS:
      hdr[got++] = c;
      if (got == 8) {
        st = ST_CMD;
        if (nFrames > 0) { armAt(u32(hdr), u32(hdr + 4)); say("ARM"); } else say("NG");
      }
      break;
    case ST_BARGS:
      hdr[got++] = c;
      if (got == 9) {
        st = ST_CMD;
        if (nFrames > 0 && grpOn && hdr[8] < SLOTS) { armAt(u32(hdr), u32(hdr + 4)); say("ARM"); startBcast('A', hdr[8]); say("BCAST"); }
        else say("NG");
      }
      break;
    case ST_GRP:
      hdr[got++] = c;
      if (got == 21) {
        st = ST_CMD;
        memcpy(grpId, hdr, 4); memcpy(grpKey, hdr + 4, 16); boardNo = hdr[20];
        saveGroup(true); lastSeq = 0;
        char g[9]; hex8(g, grpId);
        snprintf(line, sizeof line, "GROUP %s %d", g, boardNo); say(line);
      }
      break;
    case ST_SLOT:
      st = ST_CMD;
      if (c >= SLOTS) { say("NG"); break; }
      if (slotCmd == 'K') {
        if (saveSlot(c)) { snprintf(line, sizeof line, "SAVED %d %d %ld", c, nFrames, sumOf(data, nFrames)); say(line); } else say("NG");
      } else if (slotCmd == 'k') {
        if (fsOk) LittleFS.remove(slotPath(c));
        if (curSlot == c) curSlot = -1;
        snprintf(line, sizeof line, "DELETED %d", c); say(line);
      } else {
        stopAll();
        if (loadSlot(c)) { snprintf(line, sizeof line, "OK %d %ld", nFrames, sumOf(data, nFrames)); say(line); } else say("NG");
      }
      break;
    case ST_OTAHDR:
      hdr[got++] = c;
      if (got == 20) {
        st = ST_CMD;
        stopAll();
        otaSize = u32(hdr); otaGot = 0;
        for (int i = 0; i < 16; i++) sprintf(otaMd5 + i * 2, "%02x", hdr[4 + i]);
        if (scanning) { scan->stop(); scanning = false; }
        if (otaSize > 0 && Update.begin(otaSize)) { Update.setMD5(otaMd5); st = ST_OTA; say("UPDATE READY"); }
        else { snprintf(line, sizeof line, "UPDATE NG %s", Update.errorString()); say(line); }
      }
      break;
    case ST_OTA: {
      static uint8_t buf[1024]; static int bn = 0;
      buf[bn++] = c; otaGot++;
      if (bn == sizeof buf || otaGot == otaSize) {
        if (Update.write(buf, bn) != (size_t)bn) { Update.abort(); st = ST_CMD; bn = 0; snprintf(line, sizeof line, "UPDATE NG %s", Update.errorString()); say(line); break; }
        bn = 0;
      }
      if (otaGot == otaSize) {
        st = ST_CMD;
        if (Update.end(true)) { say("UPDATE OK"); delay(800); ESP.restart(); }
        else { snprintf(line, sizeof line, "UPDATE NG %s", Update.errorString()); say(line); }
      }
      break;
    }
  }
}

// ---------- Bluetooth ----------
class RxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* c) override {
    size_t n = c->getLength();
    if (n > 0) xStreamBufferSend(rxBuf, c->getData(), n, pdMS_TO_TICKS(500));
  }
};
class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer*) override { bleConnected = true; }
  void onDisconnect(BLEServer*) override { bleConnected = false; bleLost = true; }
};

void setup() {
  Serial.setRxBufferSize(8192);
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT);
  ledcAttach(PIN_A, 20000, 8);
  ledcAttach(PIN_B, 20000, 8);
  out(0);
  rxBuf = xStreamBufferCreate(8192, 1);

  uint8_t mac[6]; esp_read_mac(mac, ESP_MAC_BT);
  snprintf(devId, sizeof devId, "%02x%02x%02x", mac[3], mac[4], mac[5]);
  if (esp_reset_reason() == ESP_RST_BROWNOUT) limitPct = 85;   // c. 電圧が落ちて再起動した時は控えめに
  fsOk = LittleFS.begin(true);
  loadGroup();
  seqNo = nextSeqBase();

  BLEDevice::init("RainbowStick");
  BLEDevice::setMTU(517);
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  BLEService* svc = server->createService(SERVICE_UUID);
  BLECharacteristic* rx = svc->createCharacteristic(RX_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  rx->setCallbacks(new RxCallbacks());
  txChar = svc->createCharacteristic(TX_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  txChar->addDescriptor(new BLE2902());
  svc->start();
  adv = BLEDevice::getAdvertising();
  setNormalAdv();

  scan = BLEDevice::getScan();
  scan->setAdvertisedDeviceCallbacks(new ScanCb(), true);   // 同じ相手からの合図も毎回受け取る
  scan->setActiveScan(false);
  scan->setInterval(48);
  scan->setWindow(48);                                     // 聞きっぱなし（取りこぼしを減らす）

  delay(300);
  sayReady();
}

void loop() {
  while (Serial.available()) feed(Serial.read());
  static uint8_t chunk[512];
  size_t n;
  while ((n = xStreamBufferReceive(rxBuf, chunk, sizeof chunk, 0)) > 0) for (size_t i = 0; i < n; i++) feed(chunk[i]);
  if (st != ST_CMD && millis() - lastRx > RX_TIMEOUT_MS) {
    if (st == ST_OTA) { Update.abort(); say("UPDATE NG timeout"); }
    else say("NG");
    st = ST_CMD;
  }

  // Bluetoothが切れたら（直接つないで動かしていた時は）止める。親機だった時は、ほかの基板も止める
  if (bleLost) {
    bleLost = false;
    bool wasBcast = bcastOn && bcastCmd == 'A';
    stopAll();
    st = ST_CMD;
    delay(100);
    if (wasBcast) startBcast('S', 0); else setNormalAdv();
    Serial.println("BLE LOST");
  }

  scanCtl();
  handlePacket();
  bcastTick();

  if (armed && (long)(millis() - startAt) >= 0) { armed = false; playing = true; say("PLAY"); }

  if (playing) {
    long dt = (long)(millis() - t0);
    if (dt < 0) setTarget(0);
    else {
      unsigned long i = (unsigned long)dt / FRAME_MS;
      if (i >= (unsigned long)nFrames) { stopAll(); say("END"); }
      else setTarget(data[i]);
    }
  }
  driveTick();
}
