// 库街区社区 + 鸣潮自动签到
// 打开库街区 App 时自动抓取 token、devCode、distinct_id 并保存，没变化不弹通知；定时任务用保存的凭据签到。

function readParams() {
  var params = {};
  if (typeof Egern !== "undefined" && Egern.arguments) {
    for (var k in Egern.arguments) params[k] = Egern.arguments[k];
  }
  if (typeof $argument !== "undefined" && $argument !== null) {
    if (typeof $argument === "object") {
      for (var key in $argument) params[key] = $argument[key];
    } else if (typeof $argument === "string" && $argument) {
      $argument.split("&").forEach(function (pair) {
        var i = pair.indexOf("=");
        if (i > 0) params[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1));
      });
    }
  }
  if (typeof $environment !== "undefined" && $environment.sourcePath) {
    var hash = String($environment.sourcePath).split("#")[1] || "";
    hash.split("&").forEach(function (pair) {
      var i = pair.indexOf("=");
      if (i > 0) params[decodeURIComponent(pair.slice(0, i))] = decodeURIComponent(pair.slice(i + 1));
    });
  }
  if (typeof $environment !== "undefined" && $environment.variables) {
    for (var name in $environment.variables) params[name] = $environment.variables[name];
  }
  return params;
}

function storeGet(key) {
  if (typeof $persistentStore !== "undefined") return $persistentStore.read(key);
  if (typeof $prefs !== "undefined") return $prefs.valueForKey(key);
  return null;
}

function storeSet(key, value) {
  if (typeof $persistentStore !== "undefined") $persistentStore.write(value, key);
  else if (typeof $prefs !== "undefined") $prefs.setValueForKey(value, key);
}

function capture() {
  var headers = {};
  var raw = $request.headers || {};
  for (var name in raw) headers[name.toLowerCase()] = raw[name];
  var token = headers["token"] || "";
  if (!token) return;
  var next = {
    KURO_TOKEN: token,
    KURO_DEVCODE: headers["devcode"] || "",
    KURO_DISTINCT_ID: headers["distinct_id"] || ""
  };
  var firstCapture = !storeGet("KURO_TOKEN");
  for (var key in next) {
    if (next[key] && storeGet(key) !== next[key]) storeSet(key, next[key]);
  }
  if (firstCapture) notify("库街区签到", "凭据已更新");
}

function notify(title, body) {
  if (typeof $notification !== "undefined") $notification.post(title, "", body);
  else if (typeof $notify !== "undefined") $notify(title, "", body);
}

function post(url, headers, body) {
  return new Promise(function (resolve, reject) {
    if (typeof $task !== "undefined") {
      $task.fetch({ url: url, method: "POST", headers: headers, body: body }).then(
        function (resp) { resolve(resp.body); },
        function (err) { reject(new Error((err && err.error) || "请求失败")); }
      );
    } else {
      $httpClient.post({ url: url, headers: headers, body: body }, function (err, resp, data) {
        if (err) reject(new Error(String(err)));
        else resolve(data);
      });
    }
  });
}

async function main() {
  var params = readParams();
  var token = storeGet("KURO_TOKEN") || params.KURO_TOKEN || "";
  var devCode = storeGet("KURO_DEVCODE") || params.KURO_DEVCODE || "";
  var distinctId = storeGet("KURO_DISTINCT_ID") || params.KURO_DISTINCT_ID || "";

  if (!token) {
    notify("库街区签到失败", "还没有凭据，先打开一次库街区 App");
    return;
  }

  var results = [];

  var bbsHeaders = {
    "Host": "api.kurobbs.com",
    "token": token,
    "source": "ios",
    "lang": "zh-Hans",
    "User-Agent": "KuroGameBox/20261105141507 CFNetwork/3896.300.31 Darwin/27.3.0",
    "channelId": "1",
    "channel": "appstore",
    "version": "3.5.0",
    "model": "iPhone18,4",
    "osVersion": "27.3",
    "devCode": devCode,
    "distinct_id": distinctId,
    "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
    "Accept": "*/*",
    "Accept-Encoding": "gzip, deflate, br",
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    "priority": "u=3, i"
  };

  var gameHeaders = {
    "Host": "api.kurobbs.com",
    "token": token,
    "source": "ios",
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) KuroGameBox/3.5.0",
    "Origin": "https://web-static.kurobbs.com",
    "Accept": "application/json, text/plain, */*",
    "Accept-Encoding": "gzip, deflate, br, zstd",
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    "Sec-Fetch-Site": "same-site",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Dest": "empty",
    "priority": "u=3, i",
    "devcode": "117.182.246.3, Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) KuroGameBox/3.5.0"
  };

  try {
    var text = await post("https://api.kurobbs.com/user/signIn", bbsHeaders, "gameId=2&geeTestData=");
    var data = JSON.parse(text);
    console.log("社区签到返回：" + text);
    if (data.code === 200) {
      if (data.data && data.data.geeTest === true) results.push("社区：触发验证码（需手动签到）");
      else if (data.data && data.data.continueDays !== undefined) results.push("社区：签到成功（连签" + data.data.continueDays + "天）");
      else results.push("社区：签到成功");
    } else if (data.code === 1511) {
      results.push("社区：今日已签到");
    } else {
      results.push("社区：失败（" + (data.msg || data.code) + "）");
    }
  } catch (e) {
    results.push("社区：异常（" + e.message + "）");
  }

  try {
    var reqMonth = String(new Date().getMonth() + 1).padStart(2, "0");
    var body = "gameId=3&serverId=76402e5b20be2c39f095a152090afddc&roleId=119621903&userId=24498486&reqMonth=" + reqMonth;
    var gameText = await post("https://api.kurobbs.com/encourage/signIn/v2", gameHeaders, body);
    var gameData = JSON.parse(gameText);
    console.log("鸣潮签到返回：" + gameText);
    if (gameData.code === 200) results.push("鸣潮：签到成功");
    else if (gameData.code === 1511) results.push("鸣潮：今日已签到");
    else results.push("鸣潮：失败（" + (gameData.msg || gameData.code) + "）");
  } catch (e) {
    results.push("鸣潮：异常（" + e.message + "）");
  }

  notify("库街区签到结果", results.join("\n"));
}

var signParams = readParams();
var signValue = signParams["自动签到"];
if (signValue === undefined) signValue = signParams.SIGN;
if (signValue !== undefined) {
  storeSet("KURO_SIGN_ENABLED", (signValue === false || signValue === 0 || signValue === "0" || signValue === "false") ? "0" : "1");
} else {
  signValue = storeGet("KURO_SIGN_ENABLED");
}
var signEnabled = !(signValue === false || signValue === 0 || signValue === "0" || signValue === "false");

if (!signEnabled) {
  $done(typeof $request !== "undefined" ? {} : undefined);
} else if (typeof $request !== "undefined") {
  capture();
  $done({});
} else {
  main().then(function () { $done(); }, function (e) {
    notify("库街区签到失败", String((e && e.message) || e));
    $done();
  });
}
