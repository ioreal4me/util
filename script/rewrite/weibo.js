// 微博轻享版去广告脚本，过滤信息流、搜索、趋势、话题和个人中心接口中的广告内容。
(function () {
  function doneBody(body) {
    $done({ body: body });
  }
  function doneKeep() {
    $done({});
  }
  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function field(value, key) {
    if (value === null || typeof value === "undefined") return null;
    if (isObject(value)) {
      return typeof value[key] === "undefined" ? null : value[key];
    }
    throw new Error("cannot index value with key");
  }
  function firstItem(value) {
    if (value === null || typeof value === "undefined") return null;
    if (Array.isArray(value)) return value.length > 0 ? value[0] : null;
    throw new Error("cannot index value with number");
  }
  function isTruthy(value) {
    return value !== null && typeof value !== "undefined" && value !== false;
  }
  function iterateValues(value) {
    if (Array.isArray(value)) return value.slice();
    if (isObject(value)) {
      var keys = Object.keys(value);
      var values = [];
      for (var i = 0; i < keys.length; i++) values.push(value[keys[i]]);
      return values;
    }
    throw new Error("cannot iterate over value");
  }
  function lengthOf(value) {
    if (value === null || typeof value === "undefined") return 0;
    if (Array.isArray(value) || typeof value === "string") return value.length;
    if (isObject(value)) return Object.keys(value).length;
    throw new Error("value has no length");
  }

  // 删除信息流顶层的广告字段，并删除广告、热推和推广类型的信息流条目。
  function cleanTimeline(obj) {
    if (!isObject(obj)) {
      field(obj, "ad");
      return obj;
    }
    delete obj.ad;
    delete obj.advertises;
    delete obj.trends;
    var statuses = field(obj, "statuses");
    if (isTruthy(statuses)) {
      var list = iterateValues(statuses);
      var words = ["广告", "廣告", "热推", "熱推"];
      for (var i = 0; i < words.length; i++) {
        (function (word) {
          list = list.filter(function (item) {
            return field(item, "mblogtypename") !== word;
          });
        })(words[i]);
      }
      list = list.filter(function (item) {
        return field(field(item, "promotion"), "type") !== "ad";
      });
      obj.statuses = list;
    }
    return obj;
  }

  // 清空合作广告的广告列表和广告标识，并把广告展示开关写为关闭状态。
  function cleanCoopenAds(obj) {
    if (obj === null) obj = {};
    if (!isObject(obj)) field(obj, "data");
    var data = field(obj, "data");
    var cleared = {
      "ad_list": [],
      "pic_ad": [],
      "gdt_video_ad_ios": [],
      "display_ad": 0,
      "ad_ios_id": null,
      "app_ad_ios_id": null,
      "reserve_ad_ios_id": "",
      "reserve_app_ad_ios_id": "",
      "ad_duration": 604800,
      "ad_cd_interval": 604800
    };
    if (data === null) {
      obj.data = cleared;
    } else if (isObject(data)) {
      var keys = Object.keys(cleared);
      for (var i = 0; i < keys.length; i++) data[keys[i]] = cleared[keys[i]];
    } else {
      throw new Error("cannot merge value with object");
    }
    return obj;
  }

  // 趋势页的排序列表改为保留搜索话题一项。
  function cleanTrends(obj) {
    var order = field(field(obj, "data"), "order");
    if (isTruthy(order)) obj.data.order = ["search_topic"];
    return obj;
  }

  // 搜索话题卡片的第一张是置顶卡片时删除第一张卡片。
  function cleanSearchTopic(obj) {
    var cards = field(field(field(obj, "data"), "search_topic"), "cards");
    if (field(firstItem(cards), "type") === "searchtop") cards.splice(0, 1);
    return obj;
  }

  // 删除个人中心卡片中的会员条目，并删除条目清空后的卡片。
  function cleanUserCenter(obj) {
    var cards = field(field(obj, "data"), "cards");
    if (isTruthy(cards)) {
      var list = iterateValues(cards);
      for (var i = 0; i < list.length; i++) {
        var card = list[i];
        var items = iterateValues(field(card, "items"));
        card.items = items.filter(function (item) {
          return field(item, "type") !== "personal_vip";
        });
      }
      obj.data.cards = list.filter(function (card) {
        return lengthOf(field(card, "items")) > 0;
      });
    }
    return obj;
  }

  // 递归扫描搜索响应，删除任意层级带广告标记的条目。
  function cleanSearchAll(root) {
    var removed = 0;
    var adWords = ["广告", "廣告", "热推", "熱推"];
    function isAdStatus(status) {
      if (!status || typeof status !== "object") return false;
      if (adWords.indexOf(status.mblogtypename) !== -1) return true;
      if (status.ad_state === 1 || status.is_ad === 1) return true;
      if (status.promotion && status.promotion.type === "ad") return true;
      if (status.title && adWords.indexOf(status.title.text) !== -1) return true;
      if (status.content_auth_info && status.content_auth_info.content_auth_title === "广告") return true;
      return false;
    }
    function isAdItem(item) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      if (isAdStatus(item)) return true;
      if (item.data && isAdStatus(item.data)) return true;
      return false;
    }
    function clean(node) {
      if (Array.isArray(node)) {
        var out = [];
        for (var i = 0; i < node.length; i++) {
          var element = node[i];
          if (isAdItem(element)) {
            removed++;
            continue;
          }
          out.push(clean(element));
        }
        return out;
      }
      if (node && typeof node === "object") {
        var keys = Object.keys(node);
        for (var j = 0; j < keys.length; j++) node[keys[j]] = clean(node[keys[j]]);
        return node;
      }
      return node;
    }
    clean(root);
    try {
      console.log("[weibo-search] removed " + removed);
    } catch (e) {}
    return root;
  }

  try {
    var url = $request.url;
    var obj = JSON.parse($response.body);
    if (/^https?:\/\/api\.weibo\.cn\/2\/statuses\/.*timeline/.test(url)) {
      doneBody(JSON.stringify(cleanTimeline(obj)));
    } else if (/^https?:\/\/weibointl\.api\.weibo\.cn\/portal\.php\?a=get_coopen_ads&/.test(url)) {
      doneBody(JSON.stringify(cleanCoopenAds(obj)));
    } else if (/^https?:\/\/weibointl\.api\.weibo\.cn\/portal\.php\?a=trends&/.test(url)) {
      doneBody(JSON.stringify(cleanTrends(obj)));
    } else if (/^https?:\/\/weibointl\.api\.weibo\.cn\/portal\.php\?a=search_topic&/.test(url)) {
      doneBody(JSON.stringify(cleanSearchTopic(obj)));
    } else if (/^https?:\/\/weibointl\.api\.weibo\.cn\/portal\.php\?a=user_center&/.test(url)) {
      doneBody(JSON.stringify(cleanUserCenter(obj)));
    } else if (/^https?:\/\/api\.weibo\.cn\/2\/searchall\?/.test(url)) {
      doneBody(JSON.stringify(cleanSearchAll(obj)));
    } else {
      doneKeep();
    }
  } catch (e) {
    doneKeep();
  }
})();
