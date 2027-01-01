// 拼多多广告过滤脚本。
// 按接口删除广告字段并精简页面入口，保留响应其余字段和原有结构。

(function () {
  var url = ($request && $request.url) || '';

  function doneBody(body) {
    $done({ body: body });
  }

  function doneKeep() {
    $done({});
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  // 删除指定路径的字段，路径中间缺失或为空时不做任何改动。
  // 路径中间出现数组或基本类型时抛错，交由单步回滚保留该步之前的响应。
  function delPath(obj, path) {
    var current = obj;
    var i;
    for (i = 0; i < path.length - 1; i++) {
      if (current === null || current === undefined) return obj;
      if (!isPlainObject(current)) throw new Error('path type mismatch');
      current = current[path[i]];
    }
    if (current === null || current === undefined) return obj;
    if (!isPlainObject(current)) throw new Error('path type mismatch');
    delete current[path[path.length - 1]];
    return obj;
  }

  function delStep(path) {
    return function (obj) {
      return delPath(obj, path);
    };
  }

  // 底部栏保留首页、消息和个人中心三个入口，删除其余入口。
  // 入口为空值时删除该入口，入口为数组或基本类型时抛错回滚整步。
  function filterTabs(tabs) {
    if (!Array.isArray(tabs)) throw new Error('tabs type mismatch');
    return tabs.filter(function (tab) {
      if (tab === null) return false;
      if (!isPlainObject(tab)) throw new Error('tab type mismatch');
      return tab.link === 'index.html' || tab.link === 'chat_list.html' || tab.link === 'personal.html';
    });
  }

  // 首页底部栏保留首页、消息和个人中心三个入口，缓冲底部栏按相同规则保留三个入口。
  // 顶部选项删除选中图片、图片、高度和宽度字段，保留顶部选项的其余字段。
  function cleanHomepageTabs(obj) {
    if (!isPlainObject(obj) || !isPlainObject(obj.result)) throw new Error('result type mismatch');
    var bottomTabs = filterTabs(obj.result.bottom_tabs);
    var bufferBottomTabs = filterTabs(obj.result.buffer_bottom_tabs);
    if (!Array.isArray(obj.result.all_top_opts)) throw new Error('all_top_opts type mismatch');
    var allTopOpts = obj.result.all_top_opts.map(function (opt) {
      if (opt === null) return null;
      if (!isPlainObject(opt)) throw new Error('all_top_opts item type mismatch');
      delete opt.selected_image;
      delete opt.image;
      delete opt.height;
      delete opt.width;
      return opt;
    });
    obj.result.bottom_tabs = bottomTabs;
    obj.result.buffer_bottom_tabs = bufferBottomTabs;
    obj.result.all_top_opts = allTopOpts;
    return obj;
  }

  // 订单列表的每个订单按钮删除订单增长提示字段，保留按钮的其余字段。
  function cleanOrderButtons(obj) {
    if (!isPlainObject(obj) || !Array.isArray(obj.orders)) throw new Error('orders type mismatch');
    obj.orders.forEach(function (order) {
      if (!isPlainObject(order) || !Array.isArray(order.order_buttons)) throw new Error('order_buttons type mismatch');
      order.order_buttons.forEach(function (button) {
        if (button === null) return;
        if (!isPlainObject(button)) throw new Error('order button type mismatch');
        delete button.order_growth_tip;
      });
    });
    return obj;
  }

  // 开屏列表替换为一个展示次数为零且结束时间为零的占位项，数量字段写为一。
  // 响应其余字段原样保留，占位项不携带图片和跳转字段。
  function cleanSplash(obj) {
    if (obj === null) obj = {};
    if (!isPlainObject(obj)) throw new Error('splash type mismatch');
    obj.splash_list = [{ show_times: 0, end_time: 0 }];
    obj.size = 1;
    return obj;
  }

  var routes = [
    {
      // 首页删除不规则横幅、图标集合和搜索栏热词字段。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/alexa\/homepage\/hub\?/,
      steps: [
        delStep(['result', 'dy_module', 'irregular_banner_dy']),
        delStep(['result', 'icon_set']),
        delStep(['result', 'search_bar_hot_query']),
        cleanHomepageTabs
      ]
    },
    {
      // 搜索页删除扩展字段，保留搜索结果字段。
      match: /^https:\/\/api\.pinduoduo\.com\/search\?/,
      steps: [delStep(['expansion'])]
    },
    {
      // 个人中心删除月卡入口、个人中心样式、活动区、悬浮窗、营销横幅、不规则横幅、新人专区、推荐标题、个人横幅和三组图标字段，保留个人中心其余字段。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/philo\/personal\/hub\?/,
      steps: [
        delStep(['monthly_card_entrance']),
        delStep(['personal_center_style_v2_vo']),
        delStep(['activity_section']),
        delStep(['floating_window']),
        delStep(['marketing_banner_vo']),
        delStep(['irregular_banner']),
        delStep(['new_user_zone']),
        delStep(['recommend_header']),
        delStep(['personal_banner']),
        delStep(['result', 'monthly_card_entrance']),
        delStep(['result', 'personal_center_style_v2_vo']),
        delStep(['result', 'activity_section']),
        delStep(['result', 'floating_window']),
        delStep(['result', 'marketing_banner_vo']),
        delStep(['result', 'irregular_banner']),
        delStep(['result', 'new_user_zone']),
        delStep(['result', 'recommend_header']),
        delStep(['result', 'personal_banner']),
        delStep(['icon_set', 'icons']),
        delStep(['icon_set', 'service_section']),
        delStep(['icon_set', 'top_personal_icons'])
      ]
    },
    {
      // 整合渲染页删除底部区块列表、界面底部区块和直播悬浮信息字段。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/oak\/integration\/render\?/,
      steps: [
        delStep(['bottom_section_list']),
        delStep(['ui', 'bottom_section']),
        delStep(['ui', 'live_section', 'float_info'])
      ]
    },
    {
      // 订单详情分组删除商品列表字段，保留订单详情其余字段。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/caterham\/v3\/query\/order_detail_group\?/,
      steps: [delStep(['data', 'goods_list'])]
    },
    {
      // 订单页删除营销横幅和推荐上方配送横幅字段，保留订单信息字段。
      match: /^https:\/\/api\.pinduoduo\.com\/order\//,
      steps: [
        delStep(['marketing_banner_vo']),
        delStep(['shipping', 'banner_above_recommend'])
      ]
    },
    {
      // 订单列表删除每个订单按钮的订单增长提示字段。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/aristotle\/order_list_v4\?/,
      steps: [cleanOrderButtons]
    },
    {
      // 开屏接口把开屏列表替换为展示次数为零的占位项。
      match: /^https:\/\/api\.pinduoduo\.com\/api\/cappuccino\/splash/,
      steps: [cleanSplash]
    }
  ];

  var route = null;
  var i;
  for (i = 0; i < routes.length; i++) {
    if (routes[i].match.test(url)) {
      route = routes[i];
      break;
    }
  }
  if (!route || typeof $response === 'undefined' || !$response) {
    doneKeep();
    return;
  }

  var obj;
  try {
    obj = JSON.parse($response.body);
  } catch (_) {
    doneKeep();
    return;
  }

  // 每条原过滤规则单独执行，某条规则遇到不匹配的响应结构时保留该条规则之前的响应并继续后续规则。
  try {
    route.steps.forEach(function (step) {
      var next = clone(obj);
      try {
        var result = step(next);
        obj = result === undefined ? next : result;
      } catch (_) {
        // 本条规则不匹配响应结构时跳过本条规则。
      }
    });
    doneBody(JSON.stringify(obj));
  } catch (_) {
    doneKeep();
  }
})();
