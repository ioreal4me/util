// jd-local.js — 京东弹窗与角标接口的本地应答。
// Quantumult X 没有本地应答写法，这几个接口由脚本按原内容回答。
// 回答内容和正式模块的本地应答逐字一致。
function jdEcho() {
const url = ($request && $request.url) || "";
const m = url.match(/[?&]functionId=([^&#]+)/);
let fid = m ? m[1] : "";
try { fid = decodeURIComponent(fid); } catch (_) {}
let body = null;
if (/^(?:queryPagePopWindow|babelGetGuideTips|getWidgetV\d+|stationPullService|pendant|videoRedPacket|hourOrder_entrance_bubble|discoverCorner\w*|bottomNavigationCorner\w*)$/.test(fid)) {
body = '{"code":"0","subCode":"0","isShow":"0","msg":"success","result":{},"success":true}';
} else if (fid === "cornerCarousel") {
body = '{"code":"0","bizCode":"0","message":"success","data":{"cornerInfoList":[]}}';
} else if (fid === "getBubbleInfo" || fid === "search_recommendRanking") {
body = '{"code":"0","result":[]}';
} else if (fid === "searchBoxWord") {
body = '{"code":"0","data":[],"list":[]}';
} else if (/\/appcms\/\d+homeLabel\w*\.json/.test(url)) {
body = "{}";
}
if (body === null) return $done({});
return $done({ status: "HTTP/1.1 200 OK", headers: { "Content-Type": "application/json" }, body });
}
jdEcho();
