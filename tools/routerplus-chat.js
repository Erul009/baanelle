// RouterPlus gateway client — OpenAI-compatible chat completions
// ใช้โดย server.ps1 ผ่าน Windows Script Host (ไม่ต้องติดตั้งอะไรเพิ่ม):
//   cscript //nologo //E:JScript tools\routerplus-chat.js <request.json> <response.txt>
//
// คีย์อ่านจาก environment variable เท่านั้น (ฝั่งเซิร์ฟเวอร์): ROUTERPLUS_API_KEY
// request.json = body ของ POST /chat/completions ที่ server.ps1 สร้างขึ้น
// response.txt = บรรทัดแรกคือ HTTP status (หรือ ERR) ตามด้วย body ของคำตอบ

var ROUTERPLUS_BASE_URL = 'https://api.routerplus.com/v1';
var ROUTERPLUS_CHAT_PATH = '/chat/completions';

function readUtf8(path) {
  var stream = new ActiveXObject('ADODB.Stream');
  stream.Type = 2;
  stream.Charset = 'utf-8';
  stream.Open();
  stream.LoadFromFile(path);
  var text = stream.ReadText();
  stream.Close();
  return text;
}

function writeUtf8(path, text) {
  var stream = new ActiveXObject('ADODB.Stream');
  stream.Type = 2;
  stream.Charset = 'utf-8';
  stream.Open();
  stream.WriteText(text);
  stream.SaveToFile(path, 2);
  stream.Close();
}

var args = WScript.Arguments;
if (args.length < 2) { WScript.Quit(64); }
var inPath = args(0);
var outPath = args(1);

var shell = new ActiveXObject('WScript.Shell');
var apiKey = shell.Environment('PROCESS')('ROUTERPLUS_API_KEY');
if (!apiKey) {
  writeUtf8(outPath, 'ERR\nยังไม่ได้ตั้งค่า ROUTERPLUS_API_KEY');
  WScript.Quit(2);
}

try {
  var payload = readUtf8(inPath);
  var http = new ActiveXObject('MSXML2.ServerXMLHTTP.6.0');
  http.setTimeouts(15000, 15000, 15000, 90000);
  http.open('POST', ROUTERPLUS_BASE_URL + ROUTERPLUS_CHAT_PATH, false);
  http.setRequestHeader('Authorization', 'Bearer ' + apiKey);
  http.setRequestHeader('Content-Type', 'application/json; charset=utf-8');
  http.send(payload);
  writeUtf8(outPath, String(http.status) + '\n' + http.responseText);
  WScript.Quit(0);
} catch (err) {
  writeUtf8(outPath, 'ERR\n' + err.name + ': ' + err.message);
  WScript.Quit(1);
}