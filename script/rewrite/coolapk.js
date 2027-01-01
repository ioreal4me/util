// coolapk.js — 酷安广告过滤脚本，按接口删除广告卡片和推广入口并保留正常内容。

(function () {
  function doneBody(body) { $done({ body: body }); }
  function doneKeep() { $done({}); }

  var EMPTY = {};
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function jqT(v) { return v !== null && v !== undefined && v !== false; }
  function fieldQ(el, key) {
    if (el === null || el === undefined) return null;
    if (isObj(el)) return el[key] === undefined ? null : el[key];
    return EMPTY;
  }
  function fieldStrict(el, key) {
    if (el === null || el === undefined) return null;
    if (isObj(el)) return el[key] === undefined ? null : el[key];
    throw new Error('cannot index');
  }
  function jqMap(v, fn) {
    var list;
    if (Array.isArray(v)) list = v;
    else if (isObj(v)) list = Object.keys(v).map(function (k) { return v[k]; });
    else throw new Error('cannot iterate');
    var out = [];
    list.forEach(function (el) {
      var r = fn(el);
      if (r !== EMPTY) out.push(r);
    });
    return out;
  }
  function hasId(el) {
    var id = fieldQ(el, 'id');
    return id !== EMPTY && jqT(id);
  }
  function filterEntitiesTitle(item, title) {
    var entities = fieldStrict(item, 'entities');
    if (jqT(entities)) {
      item.entities = jqMap(entities, function (e) {
        var t = fieldQ(e, 'title');
        return t !== EMPTY && t !== title ? e : EMPTY;
      });
    }
    return item;
  }

  // 帖子详情接口删除无编号的热门回复行和置顶回复行，清空赞助卡片和带货商品字段。
  function branchDetail(obj) {
    if (obj === null) obj = {};
    if (!isObj(obj)) throw new Error('cannot index');
    if (obj.data === null || obj.data === undefined) obj.data = {};
    if (!isObj(obj.data)) throw new Error('cannot index');
    var data = obj.data;
    ['hotReplyRows', 'topReplyRows'].forEach(function (key) {
      var v = data[key];
      if (jqT(v)) data[key] = jqMap(v, function (r) { return hasId(r) ? r : EMPTY; });
      else if (v === undefined) data[key] = null;
    });
    data.detailSponsorCard = [];
    data.include_goods = [];
    data.include_goods_ids = [];
    return obj;
  }

  // 回复列表接口删除无编号的回复行，保留有编号的回复行。
  function branchReplyList(obj) {
    if (obj === null) return obj;
    if (!isObj(obj)) throw new Error('cannot index');
    if (Array.isArray(obj.data) && obj.data.length > 0) {
      obj.data = obj.data.filter(hasId);
    }
    return obj;
  }

  // 首页数据列表接口删除赞助卡片和精选配件卡片，保留其余卡片。
  function branchMainDataList(obj) {
    if (obj === null) obj = {};
    if (!isObj(obj)) throw new Error('cannot index');
    if (Array.isArray(obj.data) && obj.data.length > 0) {
      obj.data = obj.data.filter(function (item) {
        return fieldStrict(item, 'entityTemplate') !== 'sponsorCard'
          && fieldStrict(item, 'title') !== '精选配件';
      });
    } else if (obj.data === undefined) {
      obj.data = null;
    }
    return obj;
  }

  // 页面数据列表接口删除话题热议和酷安热搜卡片，删除图片缩放卡片和赞助卡片，删除指定编号的推广卡片，删除子项中标题为睡个好觉需要什么的条目。
  function branchPageDataList(obj) {
    if (obj === null) obj = {};
    if (!isObj(obj)) throw new Error('cannot index');
    var dropIds = [36104, 24309, 12889, 21063, 35730, 35846, 28374, 28375, 27332, 20090, 28773, 29343, 21106];
    if (Array.isArray(obj.data) && obj.data.length > 0) {
      obj.data = jqMap(obj.data, function (item) {
        var title = fieldQ(item, 'title');
        var template = fieldQ(item, 'entityTemplate');
        var entityId = fieldQ(item, 'entityId');
        if (title === EMPTY || template === EMPTY || entityId === EMPTY) return EMPTY;
        if (title === '话题热议' || title === '酷安热搜') return EMPTY;
        if (template === 'imageScaleCard' || template === 'sponsorCard') return EMPTY;
        if (dropIds.indexOf(entityId) >= 0) return EMPTY;
        return filterEntitiesTitle(item, '睡个好觉需要什么？');
      });
    } else if (obj.data === undefined) {
      obj.data = null;
    }
    return obj;
  }

  // 首页接口删除赞助卡片和图片轮播卡片，删除指定编号的推广卡片，删除标题为值得买和红包的卡片。
  function branchIndexV8(obj) {
    if (!isObj(obj)) throw new Error('cannot index');
    var dropIds = [8639, 29349, 33006, 32557, 28621];
    obj.data = jqMap(obj.data, function (item) {
      if (fieldStrict(item, 'entityTemplate') === 'sponsorCard') return EMPTY;
      if (fieldStrict(item, 'entityTemplate') === 'imageCarouselCard_1') return EMPTY;
      if (dropIds.indexOf(fieldStrict(item, 'entityId')) >= 0) return EMPTY;
      if (fieldStrict(item, 'title') === '值得买') return EMPTY;
      if (fieldStrict(item, 'title') === '红包') return EMPTY;
      return item;
    });
    return obj;
  }

  // 初始化接口删除指定编号和标题为关注的入口，删除编号为 20131 入口子项中标题为酷品的条目，删除各入口子项中指定编号和标题为关注的条目。
  function branchInit(obj) {
    if (!isObj(obj)) throw new Error('cannot index');
    var dropIds = [944, 945, 6390, 24455, 36839, 1635];
    var dropEntityIds = [1635, 2261, 1633, 413, 417, 1754, 1966, 2274, 1170, 1175, 1190, 2258];
    if (Array.isArray(obj.data)) {
      obj.data = obj.data.filter(function (item) {
        var entityId = fieldQ(item, 'entityId');
        var title = fieldQ(item, 'title');
        if (entityId === EMPTY || title === EMPTY) return true;
        return dropIds.indexOf(entityId) < 0 && title !== '关注';
      });
    } else if (isObj(obj.data)) {
      Object.keys(obj.data).forEach(function (key) {
        var item = obj.data[key];
        var entityId = fieldQ(item, 'entityId');
        var title = fieldQ(item, 'title');
        if (entityId !== EMPTY && title !== EMPTY
          && (dropIds.indexOf(entityId) >= 0 || title === '关注')) {
          delete obj.data[key];
        }
      });
    }
    obj.data = jqMap(obj.data, function (item) {
      var entityId = fieldQ(item, 'entityId');
      if (entityId === EMPTY) return EMPTY;
      if (entityId === 20131) {
        item.entities = jqMap(item.entities, function (e) {
          var t = fieldQ(e, 'title');
          return t !== EMPTY && t !== '酷品' ? e : EMPTY;
        });
      }
      return item;
    });
    obj.data = jqMap(obj.data, function (item) {
      var entities = fieldStrict(item, 'entities');
      if (jqT(entities)) {
        item.entities = jqMap(entities, function (e) {
          var entityId = fieldQ(e, 'entityId');
          var title = fieldQ(e, 'title');
          if (entityId === EMPTY || title === EMPTY) return EMPTY;
          return dropEntityIds.indexOf(entityId) < 0 && title !== '关注' ? e : EMPTY;
        });
      }
      return item;
    });
    return obj;
  }

  // 我的页面卡片配置接口删除文字链接卡片和指定编号的卡片，删除各卡片子项中的文字链接条目。
  function branchLoadConfig(obj) {
    if (!isObj(obj)) throw new Error('cannot index');
    var dropIds = [1001, 1003, 1004, 1005];
    obj.data = jqMap(obj.data, function (item) {
      if (fieldStrict(item, 'entityType') === 'textLink') return EMPTY;
      if (dropIds.indexOf(fieldStrict(item, 'entityId')) >= 0) return EMPTY;
      var entities = fieldStrict(item, 'entities');
      if (jqT(entities)) {
        item.entities = jqMap(entities, function (e) {
          return fieldStrict(e, 'entityType') !== 'textLink' ? e : EMPTY;
        });
      }
      return item;
    });
    return obj;
  }

  var url = ($request && $request.url) || '';
  var obj;
  try {
    if (typeof $response === 'undefined' || !$response) { doneKeep(); return; }
    obj = JSON.parse($response.body);
  } catch (_) {
    doneKeep();
    return;
  }

  try {
    if (/^https:\/\/api\.coolapk\.com\/v6\/feed\/detail\?/.test(url)) obj = branchDetail(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/feed\/replyList/.test(url)) obj = branchReplyList(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/main\/dataList/.test(url)) obj = branchMainDataList(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/page\/dataList/.test(url)) obj = branchPageDataList(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/main\/indexV8/.test(url)) obj = branchIndexV8(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/main\/init/.test(url)) obj = branchInit(obj);
    else if (/^https:\/\/api\.coolapk\.com\/v6\/account\/loadConfig\?key=my_page_card_config/.test(url)) obj = branchLoadConfig(obj);
    else { doneKeep(); return; }
  } catch (_) {
    doneKeep();
    return;
  }

  doneBody(JSON.stringify(obj));
})();
