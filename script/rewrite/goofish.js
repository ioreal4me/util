// 闲鱼去广告脚本，删除广告和运营内容，精简首页、搜索、我的页面和商品详情页面。
// 我的页面保留会员卡标题和默认背景。
(function () {
  var KEEP = {};

  function doneKeep() {
    $done({});
  }

  function doneBody(body) {
    $done({ body: body });
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  // 读取对象字段，空值读取结果为空，字符串和数组和数字和布尔值读取字段时抛出错误。
  function field(value, key) {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (isObject(value)) {
      return value[key];
    }
    throw new Error("cannot index value");
  }

  function readPath(root, path) {
    var value = root;
    for (var i = 0; i < path.length; i++) {
      if (typeof path[i] === "number") {
        if (value === null || value === undefined) {
          return undefined;
        }
        if (!Array.isArray(value)) {
          throw new Error("cannot index value");
        }
        value = value[path[i]];
      } else {
        value = field(value, path[i]);
      }
    }
    return value;
  }

  // 赋值时创建缺失的中间对象，中间值为空时替换为新对象。
  function assignPath(root, path, value) {
    if (path.length === 0) {
      return value;
    }
    var key = path[0];
    var rest = path.slice(1);
    if (typeof key === "number") {
      if (root === null || root === undefined) {
        root = [];
      }
      if (!Array.isArray(root)) {
        throw new Error("cannot index value");
      }
      root[key] = assignPath(root[key], rest, value);
      return root;
    }
    if (root === null || root === undefined) {
      root = {};
    }
    if (!isObject(root)) {
      throw new Error("cannot index value");
    }
    root[key] = assignPath(root[key], rest, value);
    return root;
  }

  // 删除字段时缺失路径不产生任何变化，中间值类型不符时抛出错误。
  function deletePath(root, path) {
    var parent = root;
    for (var i = 0; i < path.length - 1; i++) {
      if (parent === null || parent === undefined) {
        return root;
      }
      if (typeof path[i] === "number") {
        if (!Array.isArray(parent)) {
          throw new Error("cannot index value");
        }
        parent = parent[path[i]];
      } else {
        if (!isObject(parent)) {
          throw new Error("cannot index value");
        }
        parent = parent[path[i]];
      }
    }
    if (parent === null || parent === undefined) {
      return root;
    }
    var last = path[path.length - 1];
    if (typeof last === "number") {
      if (!Array.isArray(parent)) {
        throw new Error("cannot index value");
      }
      if (last < parent.length) {
        parent.splice(last, 1);
      }
    } else {
      if (!isObject(parent)) {
        throw new Error("cannot index value");
      }
      delete parent[last];
    }
    return root;
  }

  // 列表过滤要求目标值为数组，目标值缺失或类型不符时抛出错误并放行原响应。
  function filterPath(root, path, predicate) {
    var list = readPath(root, path);
    if (!Array.isArray(list)) {
      throw new Error("cannot iterate value");
    }
    var kept = [];
    for (var i = 0; i < list.length; i++) {
      if (predicate(list[i])) {
        kept.push(list[i]);
      }
    }
    return assignPath(root, path, kept);
  }

  function hasApi(url, api) {
    var marker = "/" + api;
    var pos = url.indexOf(marker);
    while (pos !== -1) {
      var next = url.charAt(pos + marker.length);
      if (next === "" || next === "/" || next === "?" || next === "#") {
        return true;
      }
      pos = url.indexOf(marker, pos + 1);
    }
    return false;
  }

  // 请求阶段把 Accept-Encoding 改为 gzip 并删除字典协商头，响应体不再是 zstd-d 压缩数据。
  function forceGzip() {
    var headers = {};
    var source = ($request && $request.headers) || {};
    for (var key in source) {
      var lower = key.toLowerCase();
      if (lower === "accept-encoding" ||
          lower === "sec-available-dictionary" ||
          lower === "available-dictionary") {
        continue;
      }
      headers[key] = source[key];
    }
    headers["Accept-Encoding"] = "gzip";
    $done({ headers: headers });
  }

  try {
    if (typeof $response === "undefined" || !$response) {
      forceGzip();
      return;
    }
    if (typeof $response.body !== "string" || $response.body === "") {
      doneKeep();
      return;
    }
    var url = ($request && $request.url) || "";
    var obj = JSON.parse($response.body);
    if (obj !== null && typeof obj !== "object") {
      doneKeep();
      return;
    }
    if (Array.isArray(obj)) {
      doneKeep();
      return;
    }
    var result = KEEP;

    // 搜索页遮罩广告删除整个 data 字段。
    if (hasApi(url, "mtop.taobao.idlemtopsearch.search.shade")) {
      result = deletePath(obj, ["data"]);
    }
    // 搜索页频道列表清空 tabList 字段。
    else if (hasApi(url, "mtop.taobao.idlemtopsearch.search.activate.tablist")) {
      result = assignPath(obj, ["data", "tabList"], []);
    }
    // 搜索结果删除前缀栏，清空顶部列表，删除广告商品和类目选择卡片和市场发布卡片。
    else if (hasApi(url, "mtop.taobao.idlemtopsearch.search")) {
      result = deletePath(obj, ["data", "resultPrefixBar"]);
      result = assignPath(result, ["data", "topList"], []);
      result = filterPath(result, ["data", "resultList"], function (item) {
        var exContent = field(field(field(field(item, "data"), "item"), "main"), "exContent");
        return field(exContent, "isAliMaMaAD") !== true;
      });
      result = filterPath(result, ["data", "resultList"], function (item) {
        var exContent = field(field(field(field(item, "data"), "item"), "main"), "exContent");
        return field(exContent, "isAliMaMaAD") !== "true";
      });
      result = filterPath(result, ["data", "resultList"], function (item) {
        var template = field(field(item, "data"), "template");
        return field(template, "name") !== "idlefish_search_card_category_select";
      });
      result = filterPath(result, ["data", "resultList"], function (item) {
        var template = field(field(item, "data"), "template");
        return field(template, "name") !== "idlefish_search_spu_market_publish";
      });
    }
    // 关注页推荐信息流保留已关注用户的内容，下一页标记改为 false。
    else if (hasApi(url, "mtop.taobao.idle.fun.follow.recommend.feed.list")) {
      result = assignPath(obj, ["data", "nextPage"], "false");
      result = filterPath(result, ["data", "sections"], function (item) {
        var userInfo = field(field(item, "cardData"), "userInfo");
        return field(userInfo, "attention") === "true";
      });
    }
    // 关注页常访问区域清空 sections 字段。
    else if (hasApi(url, "mtop.taobao.idle.fun.follow.often.visit")) {
      result = assignPath(obj, ["data", "sections"], []);
    }
    // 首页信息流删除挂件和横幅，清空顶部列表，保留商品卡片，删除广告卡片和运营卡片。
    else if (hasApi(url, "mtop.taobao.idlehome.home.nextfresh")) {
      result = deletePath(obj, ["data", "widgetReturnDO"]);
      result = deletePath(result, ["data", "bannerReturnDO"]);
      result = assignPath(result, ["data", "homeTopList"], []);
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "data"), "bizType") !== "AD";
      });
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "data"), "bizType") !== "homepage";
      });
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "template"), "name") !== "fish_home_yunying_card_d3";
      });
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "template"), "name") !== "idlefish_seafood_market";
      });
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "template"), "name") !== "fish_home_chat_room";
      });
      result = filterPath(result, ["data", "sections"], function (item) {
        return field(field(item, "data"), "cardTypeValue") === "Item";
      });
    }
    // 定位地区页信息流删除 bizType 为 AD 的广告卡片。
    else if (hasApi(url, "mtop.taobao.idle.local.home")) {
      result = filterPath(obj, ["data", "sections"], function (item) {
        return field(field(item, "data"), "bizType") !== "AD";
      });
    }
    // 首页顶部频道保留频道一和频道二，保留主频道和回收频道，清空回收频道的右上角图片。
    else if (hasApi(url, "mtop.taobao.idlehome.home.circle.list")) {
      result = filterPath(obj, ["data", "circleList"], function (item) {
        var circleId = field(item, "circleId");
        return circleId === "1" || circleId === "2";
      });
      result = filterPath(result, ["data", "headList"], function (item) {
        var bizCode = field(item, "bizCode");
        return bizCode === "main" || bizCode === "recycle";
      });
      result = filterPath(result, ["data", "next", "headList"], function (item) {
        var bizCode = field(item, "bizCode");
        return bizCode === "main" || bizCode === "recycle";
      });
      result = clearRecycleTag(result, ["data", "headList"]);
      result = clearRecycleTag(result, ["data", "next", "headList"]);
    }
    // 圈子页横幅列表清空 bannerList 字段。
    else if (hasApi(url, "mtop.taobao.idle.circle.myself.banner/1.0")) {
      result = assignPath(obj, ["data", "bannerList"], []);
    }
    // 圈子页访问记录清空 visitedCircleList 字段。
    else if (hasApi(url, "mtop.taobao.idle.circle.visited/1.0")) {
      result = assignPath(obj, ["data", "visitedCircleList"], []);
    }
    // 我的页面保留序号为 0 和 1 和 3 的区域，清空底部能力区域。
    // 会员卡保留标题和默认背景，删除定位列表和标签和轮播和箭头链接和气泡和红包，清空图片和提示文字。
    else if (hasApi(url, "mtop.idle.user.page.my.adapter")) {
      result = filterPath(obj, ["data", "container", "sections"], function (item) {
        var index = field(item, "index");
        return index === "0" || index === "1" || index === "3";
      });
      var head = ["data", "container", "sections", 0, "item"];
      var exContent = head.concat(["level", "exContent"]);
      result = deletePath(result, exContent.concat(["ipList"]));
      result = deletePath(result, exContent.concat(["tag"]));
      result = deletePath(result, exContent.concat(["swiper"]));
      result = deletePath(result, head.concat(["redbag"]));
      result = deletePath(result, exContent.concat(["arrowUrl"]));
      result = deletePath(result, exContent.concat(["bubble"]));
      result = assignPath(result, exContent.concat(["image"]), "");
      result = assignPath(result, exContent.concat(["tips"]), "");
      result = assignPath(result, ["data", "ability"], []);
    }
    // 商品详情页周边推荐清空跳转链接和商品编号和名称和描述和地点名称和周边商品列表。
    else if (hasApi(url, "mtop.taobao.idle.local.nearby.itemdetail.enter")) {
      result = assignPath(obj, ["data", "targetUrl"], "");
      result = assignPath(result, ["data", "trackParams", "itemIds"], "");
      result = assignPath(result, ["data", "name"], "");
      result = assignPath(result, ["data", "desc"], "");
      result = assignPath(result, ["data", "poiName"], "");
      result = assignPath(result, ["data", "nearbyItemInfoList"], []);
    }
    // 同城页删除活动入口卡片。
    else if (hasApi(url, "mtop.taobao.idle.local.flow.plat.section")) {
      result = filterPath(obj, ["data", "data", "components"], function (item) {
        return field(item, "key") !== "fish_home_activity_enter_cardV1";
      });
    }
    // 购买信息流清空 sections 字段，商品数量改为 0，下一页标记改为 false。
    else if (hasApi(url, "mtop.taobao.idle.item.buy.feeds")) {
      result = assignPath(obj, ["data", "sections"], []);
      result = assignPath(result, ["data", "feedsCount"], 0);
      result = assignPath(result, ["data", "nextPage"], false);
    }
    // 交易详情页删除横幅组件。
    else if (hasApi(url, "mtop.taobao.idle.trade.full.info")) {
      var removedRender = "bannerVO";
      result = filterPath(obj, ["data", "components"], function (item) {
        return field(item, "render") !== removedRender;
      });
    }
    // 订单页删除权益氛围字段和极速购买组件。
    else if (hasApi(url, "mtop.taobao.idle.trade.order.render")) {
      result = deletePath(obj, ["data", "bottomBarVO", "benefitPointAtmosphere"]);
      result = filterPath(result, ["data", "components"], function (item) {
        return field(item, "render") !== "meanTimeBuyVO";
      });
    }
    // 我的页面分组横幅清空 bannerList 字段。
    else if (hasApi(url, "mtop.taobao.idle.group.myself.banner")) {
      result = assignPath(obj, ["data", "bannerList"], []);
    }
    // 用户策略列表删除整个 data 字段。
    else if (hasApi(url, "mtop.taobao.idle.user.strategy.list")) {
      result = deletePath(obj, ["data"]);
    }
    // 首页挂件刷新清空顶部列表。
    else if (hasApi(url, "mtop.taobao.idlehome.widget.refresh.get")) {
      result = assignPath(obj, ["data", "homeTopList"], []);
    }

    if (result === KEEP) {
      doneKeep();
    } else {
      doneBody(JSON.stringify(result));
    }
  } catch (e) {
    doneKeep();
  }

  function clearRecycleTag(root, path) {
    var list = readPath(root, path);
    if (!Array.isArray(list)) {
      throw new Error("cannot iterate value");
    }
    for (var i = 0; i < list.length; i++) {
      if (field(list[i], "bizCode") === "recycle") {
        list[i] = assignPath(list[i], ["showInfo", "rightTagImage"], {});
      }
    }
    return root;
  }

})();
