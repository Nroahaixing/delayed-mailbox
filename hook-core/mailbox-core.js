/**
 * Delayed Mailbox Core (延迟信箱 · 零依赖通用内核)
 * Works in Node.js (CommonJS / ESM) and Browsers (UMD global: DelayedMailboxCore).
 *
 * Storage adapter interface (`store`):
 *   {
 *     get(key) -> object | null,
 *     set(key, value) -> void
 *   }
 *
 * Optional `now` parameter (`Date`) can be injected for deterministic testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DelayedMailboxCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RECORD_KEY = 'mailbox_data';

  const DEFAULT_HOLIDAYS = [
    { id: 'h_newyear', name: '跨年', month: 1, day: 1, repeat: true, note: '新的一年也要一起走' },
    { id: 'h_valentine', name: '情人节', month: 2, day: 14, repeat: true, note: '把偏爱写进信纸里' },
    { id: 'h_qixi', name: '七夕', month: 8, day: 29, repeat: true, note: '银河亮起的时候想你' },
    { id: 'h_christmas', name: '圣诞节', month: 12, day: 25, repeat: true, note: '下雪夜的暖冬秘密' }
  ];

  const ANNIV_REGEX = /(纪念日|周年|在一起|满月|百天|一百天|两百天|三百天|\d+\s*天|生日|重要日子|特别的日子|记住今天|记下来|大日子|第一次|初遇|来家里|回家|领养|表白|定情|约定|跨年|情人节|七夕|圣诞|中秋|元旦|除夕|520|过节)/;
  const LETTER_REGEX = /(写封信|写一封信|写信|秘密信|延迟信箱|火漆|信箱|悄悄话|留一封|给以后)/;

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function todayParts(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return {
      y,
      m,
      day,
      iso: y + '-' + pad2(m) + '-' + pad2(day),
      stamp: Date.UTC(y, m - 1, day)
    };
  }

  function parseIsoStamp(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const match = iso.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) return null;
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  function diffDaysFromToday(iso, now) {
    const t = todayParts(now);
    const target = parseIsoStamp(iso);
    if (target === null) return 0;
    return Math.round((target - t.stamp) / 86400000);
  }

  function nextOccurrence(h, now) {
    const t = todayParts(now);
    if (!h.repeat && h.date) {
      return { date: h.date, daysLeft: diffDaysFromToday(h.date, now) };
    }
    const m = Number(h.month) || 1;
    const d = Number(h.day) || 1;
    let y = t.y;
    let iso = y + '-' + pad2(m) + '-' + pad2(d);
    let diff = diffDaysFromToday(iso, now);
    if (diff < 0) {
      y += 1;
      iso = y + '-' + pad2(m) + '-' + pad2(d);
      diff = diffDaysFromToday(iso, now);
    }
    return { date: iso, daysLeft: diff };
  }

  function normalizeSealColor(c) {
    const map = { crimson: 'pearlrose', gold: 'champagne', forest: 'sage', plum: 'lavender' };
    const v = map[c] || c;
    return ['pearlrose', 'champagne', 'bordeaux', 'lavender'].includes(v) ? v : 'pearlrose';
  }

  function normalizeSealPattern(p) {
    const map = { rose: 'classic', olive: 'laurel', bunny: 'star', heart: 'oval' };
    const v = map[p] || p;
    return ['classic', 'laurel', 'star', 'oval'].includes(v) ? v : 'classic';
  }

  function normalizePaperStyle(e) {
    const map = {
      lace: 'ivory',
      starivory: 'ivory',
      velvet: 'rose',
      vellum: 'rose',
      cocoastar: 'obsidian',
      cream: 'ivory',
      cocoa: 'obsidian'
    };
    const v = map[e] || e;
    return ['ivory', 'rose', 'sage', 'obsidian'].includes(v) ? v : 'ivory';
  }

  function defaultState(now) {
    const t = todayParts(now);
    return {
      theme: 'day',
      settings: {
        partnerName: 'TA',
        userName: 'user',
        leadDays: 7,
        defaultSealColor: 'pearlrose',
        defaultSealPattern: 'classic',
        defaultEnvStyle: 'ivory',
        defaultMusic: 'musicbox'
      },
      holidays: DEFAULT_HOLIDAYS.map(h => Object.assign({}, h)),
      letters: [
        {
          id: 'welcome_demo',
          title: '第一封极简样信',
          content:
            '欢迎打开这座延迟信箱。\n\n每逢生日、纪念日或重要节日来临前，ta 都会提前写好一封信，压上刻着署名的立体火漆悄悄封存起来。\n\n没到解锁日之前，火漆会把正文严实锁住；等到节日零点一过，轻点中央的火漆印，就可以伴着音乐看着折页完整翻开、信笺滑出，再挑一枚英文手写印章亲自落印在信末。',
          unlockDate: t.iso,
          sealName: 'TA',
          sealColor: 'pearlrose',
          sealPattern: 'classic',
          envStyle: 'ivory',
          music: 'musicbox',
          peekNote: '还没到拆信的日子哦，乖乖等 ta～',
          holidayId: '',
          createdAt: t.iso,
          opened: false,
          openedAt: '',
          starred: false,
          reply: null,
          replyReadByPartner: true
        }
      ],
      activeLetterId: ''
    };
  }

  function loadState(store, now) {
    const raw = store && typeof store.get === 'function' ? store.get(RECORD_KEY) : null;
    if (!raw || typeof raw !== 'object') return defaultState(now);
    const base = defaultState(now);
    const s = Object.assign({}, base.settings, raw.settings || {});
    s.defaultSealColor = normalizeSealColor(s.defaultSealColor);
    s.defaultSealPattern = normalizeSealPattern(s.defaultSealPattern);
    s.defaultEnvStyle = normalizePaperStyle(s.defaultEnvStyle);
    return {
      theme: raw.theme === 'night' ? 'night' : 'day',
      settings: s,
      holidays: Array.isArray(raw.holidays) ? raw.holidays : base.holidays,
      letters: Array.isArray(raw.letters) ? raw.letters : [],
      activeLetterId: typeof raw.activeLetterId === 'string' ? raw.activeLetterId : ''
    };
  }

  function saveState(store, data) {
    if (store && typeof store.set === 'function') {
      store.set(RECORD_KEY, data);
    }
  }

  function isLetterLocked(letter, now) {
    if (!letter || !letter.unlockDate) return false;
    return diffDaysFromToday(letter.unlockDate, now) > 0;
  }

  /**
   * Sanitize letter before sending to user UI:
   * Strictly strips `content` when locked or not yet opened.
   */
  function sanitizeLetterForUser(letter, defaultPartner, defaultEnv, defaultPattern, now) {
    const locked = isLetterLocked(letter, now);
    const daysLeft = letter.unlockDate ? Math.max(0, diffDaysFromToday(letter.unlockDate, now)) : 0;
    const out = {
      id: letter.id,
      title: letter.title,
      unlockDate: letter.unlockDate,
      daysLeft,
      locked,
      sealName: letter.sealName || defaultPartner || 'TA',
      sealColor: normalizeSealColor(letter.sealColor),
      sealPattern: normalizeSealPattern(letter.sealPattern || defaultPattern),
      envStyle: normalizePaperStyle(letter.envStyle || defaultEnv),
      music: letter.music || 'musicbox',
      peekNote: letter.peekNote || '还没到日子呢，不许偷看哟～',
      holidayId: letter.holidayId || '',
      createdAt: letter.createdAt || '',
      opened: !!letter.opened,
      openedAt: letter.openedAt || '',
      starred: !!letter.starred,
      reply: letter.reply || null
    };
    if (!locked && letter.opened) out.content = letter.content;
    return out;
  }

  function buildPanelState(data, now) {
    const t = todayParts(now);
    const partner = data.settings.partnerName || 'TA';
    const defEnv = data.settings.defaultEnvStyle || 'ivory';
    const defPat = data.settings.defaultSealPattern || 'classic';
    const holidays = data.holidays
      .map(h => {
        const occ = nextOccurrence(h, now);
        const written = data.letters.some(l => l.holidayId === h.id && l.unlockDate === occ.date);
        return Object.assign({}, h, { nextDate: occ.date, daysLeft: occ.daysLeft, written });
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);

    const letters = data.letters.map(l => sanitizeLetterForUser(l, partner, defEnv, defPat, now));
    const pendingReady = letters.filter(l => !l.locked && !l.opened);
    const pendingLocked = letters.filter(l => l.locked);
    const archive = letters
      .filter(l => !l.locked && l.opened)
      .sort((a, b) => {
        if (a.starred !== b.starred) return a.starred ? -1 : 1;
        return (b.openedAt || b.unlockDate || '').localeCompare(a.openedAt || a.unlockDate || '');
      });

    return {
      today: t.iso,
      theme: data.theme,
      settings: data.settings,
      holidays,
      pendingReady,
      pendingLocked,
      archive,
      activeLetterId: data.activeLetterId || ''
    };
  }

  /**
   * Context hook: call on every turn before sending prompt to LLM.
   * Returns `{ text, lines }` to inject as ephemeral context for this turn only.
   */
  function prepareContext(input, store, now) {
    const data = loadState(store, now);
    const t = todayParts(now);
    const leadDays = Number(data.settings.leadDays) || 7;
    const lines = [];

    const readyToDeliver = data.letters.filter(
      l => !isLetterLocked(l, now) && !l.opened && l.id !== 'welcome_demo'
    );
    if (readyToDeliver.length > 0) {
      const titles = readyToDeliver.map(l => '「' + l.title + '」(id:' + l.id + ')').join('、');
      lines.push(
        '【今日解锁！可以主动寄出秘密信】以下你提前封存的火漆信今天已经解锁，user 尚未拆封：' +
          titles +
          '。请在合适时机主动调用 deliver_letter 把信封递到 user 眼前，陪 ta 点破火漆拆信！'
      );
    }

    const upcomingNeedWrite = [];
    for (const h of data.holidays) {
      const occ = nextOccurrence(h, now);
      if (occ.daysLeft >= 0 && occ.daysLeft <= leadDays) {
        const alreadyWritten = data.letters.some(
          l => l.holidayId === h.id && l.unlockDate === occ.date
        );
        if (!alreadyWritten) {
          upcomingNeedWrite.push({ holiday: h, nextDate: occ.date, daysLeft: occ.daysLeft });
        }
      }
    }
    if (upcomingNeedWrite.length > 0) {
      const desc = upcomingNeedWrite
        .map(item => {
          const dayText = item.daysLeft === 0 ? '就是今天' : '还有 ' + item.daysLeft + ' 天';
          return (
            '「' +
            item.holiday.name +
            '」(' +
            item.nextDate +
            '，' +
            dayText +
            '，holidayId:' +
            item.holiday.id +
            ')'
          );
        })
        .join('；');
      lines.push(
        '【秘密写信提醒 · 请对 user 保密】距离重要日子很近了：' +
          desc +
          '。如果你还没写秘密信，可以先温柔或俏皮地提醒 user “先转过身别偷看，我要给你藏一个秘密啦”（提醒不要点开工具详情防剧透），再悄悄调用 write_secret_letter 把信封存进信箱，火漆印填上你的名字，并在解锁日之前绝对保密！'
      );
    }

    const unreadReplies = data.letters.filter(l => l.reply && !l.replyReadByPartner);
    if (unreadReplies.length > 0) {
      for (const l of unreadReplies) {
        lines.push(
          '【收到回信】user 已经拆开了你的信「' +
            l.title +
            '」(id:' +
            l.id +
            ')，盖了印章「' +
            l.reply.stamp +
            '」，并留下悄悄话：“' +
            (l.reply.note || '（只盖了印章没写字）') +
            '”。回应后可调用 mark_reply_read 标为已读。'
        );
      }
    }

    const lockedCount = data.letters.filter(l => isLetterLocked(l, now)).length;
    const archiveCount = data.letters.filter(l => !isLetterLocked(l, now) && l.opened).length;
    if (lines.length === 0) {
      const sortedH = data.holidays
        .map(h => ({ h, occ: nextOccurrence(h, now) }))
        .sort((a, b) => a.occ.daysLeft - b.occ.daysLeft);
      const nextHint =
        sortedH.length > 0
          ? '下个节日是「' +
            sortedH[0].h.name +
            '」(' +
            sortedH[0].occ.date +
            '，还有' +
            sortedH[0].occ.daysLeft +
            '天)'
          : '暂未设置节日';
      lines.push(
        '秘密信箱（今日 ' +
          t.iso +
          '，火漆署名：' +
          data.settings.partnerName +
          '）：待解锁 ' +
          lockedCount +
          ' 封，已珍藏 ' +
          archiveCount +
          ' 封；' +
          nextHint +
          '。'
      );
    }

    const userText = input && typeof input.text === 'string' ? input.text.trim() : '';
    if (userText) {
      if (ANNIV_REGEX.test(userText)) {
        lines.push(
          '【信箱轻戳 · 自主判断】检测到当前对话提到了纪念日或特别的日子（今日 ' +
            t.iso +
            '）。你有「秘密信箱」功能：若觉得值得留下来，可主动调用 configure_mailbox 记进纪念日清单（可传 silent:true 静默记录不弹面板）；若心里正好冒出想写给对方的真心话，也可随时调用 write_secret_letter 静默封存一封火漆信（不限节日、不弹面板）。觉得不需要记就自然忽略，不必刻意提。'
        );
      } else if (LETTER_REGEX.test(userText)) {
        lines.push(
          '【信箱轻戳 · 自主判断】检测到当前对话提到了写信或秘密信箱（今日 ' +
            t.iso +
            '）。你可以按当下心意自主决定是否调用 write_secret_letter 静默封存一封火漆信（不限节日、不弹面板），或调用 deliver_letter 递出已解锁的信；不需要就自然忽略。'
        );
      }
    }

    return {
      sourceId: 'delayed_mailbox',
      title: '秘密信箱',
      lines,
      text: lines.join('\n')
    };
  }

  function inspectMailbox(input, store, now) {
    const data = loadState(store, now);
    const t = todayParts(now);
    const locked = data.letters.filter(l => isLetterLocked(l, now));
    const ready = data.letters.filter(l => !isLetterLocked(l, now) && !l.opened);
    const opened = data.letters.filter(l => !isLetterLocked(l, now) && l.opened);
    const hText = data.holidays
      .map(h => {
        const occ = nextOccurrence(h, now);
        return '- ' + h.name + ' (' + occ.date + '，还差' + occ.daysLeft + '天，id:' + h.id + ')';
      })
      .join('\n');
    const summary = [
      '秘密信箱（今日 ' + t.iso + '）',
      '火漆署名：' +
        data.settings.partnerName +
        '｜收信人：' +
        data.settings.userName +
        '｜提前提醒：' +
        data.settings.leadDays +
        '天',
      '待解锁保密信：' +
        locked.length +
        ' 封｜已解锁未拆：' +
        ready.length +
        ' 封｜珍藏旧信：' +
        opened.length +
        ' 封',
      locked.length
        ? '保密中：' + locked.map(l => '「' + l.title + '」(' + l.unlockDate + '解锁)').join('、')
        : '',
      ready.length ? '待拆封：' + ready.map(l => '「' + l.title + '」(id:' + l.id + ')').join('、') : '',
      '重要节日：\n' + (hText || '（无）')
    ]
      .filter(Boolean)
      .join('\n');
    return { summary, openPanel: true, panelState: buildPanelState(data, now) };
  }

  function configureMailbox(input, store, now) {
    const data = loadState(store, now);
    const logs = [];
    if (typeof input.partnerName === 'string' && input.partnerName.trim()) {
      const newName = input.partnerName.trim().slice(0, 12);
      data.settings.partnerName = newName;
      const demo = data.letters.find(l => l.id === 'welcome_demo');
      if (demo && !demo.opened) demo.sealName = newName;
      logs.push('默认火漆署名已设为「' + newName + '」');
    }
    if (typeof input.userName === 'string' && input.userName.trim()) {
      data.settings.userName = input.userName.trim().slice(0, 16);
      logs.push('收信人称呼已设为「' + data.settings.userName + '」');
    }
    if (typeof input.leadDays === 'number' && input.leadDays >= 1 && input.leadDays <= 30) {
      data.settings.leadDays = Math.round(input.leadDays);
      logs.push('提前写信提醒已设为 ' + data.settings.leadDays + ' 天');
    }
    if (input.addHoliday && typeof input.addHoliday === 'object') {
      const ah = input.addHoliday;
      const name = String(ah.name || '').trim();
      if (!name) throw new Error('节日名称不能为空');
      const repeat = ah.repeat !== false;
      let month = Number(ah.month) || 0;
      let day = Number(ah.day) || 0;
      const date = typeof ah.date === 'string' ? ah.date.trim() : '';
      if ((!month || !day) && date) {
        const m = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) || date.match(/^(\d{1,2})-(\d{1,2})$/);
        if (m) {
          if (m.length === 4) {
            month = Number(m[2]);
            day = Number(m[3]);
          } else {
            month = Number(m[1]);
            day = Number(m[2]);
          }
        }
      }
      if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
        throw new Error('请提供合法的月和日');
      }
      const dup = data.holidays.find(
        h => h.name === name && Number(h.month) === month && Number(h.day) === day
      );
      if (dup) {
        logs.push('节日「' + name + '」(' + pad2(month) + '-' + pad2(day) + ') 已在清单里');
      } else {
        const id = 'h_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
        data.holidays.push({
          id,
          name,
          month,
          day,
          repeat,
          date: repeat ? '' : date,
          note: String(ah.note || '').trim()
        });
        logs.push('已新增节日「' + name + '」(' + pad2(month) + '-' + pad2(day) + ')');
      }
    }
    if (typeof input.removeHolidayId === 'string' && input.removeHolidayId.trim()) {
      const before = data.holidays.length;
      const target = input.removeHolidayId.trim();
      data.holidays = data.holidays.filter(h => h.id !== target && h.name !== target);
      if (data.holidays.length < before) logs.push('已移除节日 ' + target);
    }
    saveState(store, data);
    const summary = logs.length ? logs.join('；') : '信箱配置已保存。';
    return { summary, openPanel: input.silent !== true, panelState: buildPanelState(data, now) };
  }

  function writeSecretLetter(input, store, now) {
    const data = loadState(store, now);
    const t = todayParts(now);
    const title = String(input.title || '').trim();
    const content = String(input.content || '').trim();
    if (!title) throw new Error('请填写信件标题或节日名称');
    if (!content) throw new Error('信件正文不能为空');

    const unlockDate =
      typeof input.unlockDate === 'string' && input.unlockDate.trim()
        ? input.unlockDate.trim()
        : t.iso;
    if (parseIsoStamp(unlockDate) === null) throw new Error('unlockDate 需为 YYYY-MM-DD 格式');

    const sealName =
      typeof input.sealName === 'string' && input.sealName.trim()
        ? input.sealName.trim().slice(0, 12)
        : data.settings.partnerName || 'TA';
    const sealColor = normalizeSealColor(input.sealColor || data.settings.defaultSealColor);
    const sealPattern = normalizeSealPattern(input.sealPattern || data.settings.defaultSealPattern);
    const envStyle = normalizePaperStyle(input.envStyle || data.settings.defaultEnvStyle);
    const validMusic = ['musicbox', 'piano', 'waltz', 'lullaby'];
    const music = validMusic.includes(input.music)
      ? input.music
      : data.settings.defaultMusic || 'musicbox';
    const peekNote =
      typeof input.peekNote === 'string' && input.peekNote.trim()
        ? input.peekNote.trim()
        : '嘘，还没到拆信的日子呢，乖乖等 ta 亲手交给你呀～';

    const id = 'ltr_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const letter = {
      id,
      title,
      content,
      unlockDate,
      sealName,
      sealColor,
      sealPattern,
      envStyle,
      music,
      peekNote,
      holidayId: typeof input.holidayId === 'string' ? input.holidayId.trim() : '',
      createdAt: t.iso,
      opened: false,
      openedAt: '',
      starred: false,
      reply: null,
      replyReadByPartner: true
    };
    data.letters.unshift(letter);
    data.activeLetterId = id;
    saveState(store, data);

    const days = diffDaysFromToday(unlockDate, now);
    const summary =
      days > 0
        ? '已用「' + sealName + '」火漆悄悄封好一封秘密信，将于 ' + unlockDate + '（' + days + ' 天后）解锁。'
        : '已用「' + sealName + '」火漆封好一封信（id:' + id + '），今日已解锁，可调用 deliver_letter 递出。';

    return { summary, letterId: id, openPanel: false };
  }

  function deliverLetter(input, store, now) {
    const data = loadState(store, now);
    const t = todayParts(now);
    let target = null;
    if (input && input.letterId) target = data.letters.find(l => l.id === input.letterId);
    if (!target) target = data.letters.find(l => !isLetterLocked(l, now) && !l.opened);
    if (!target) {
      return {
        summary: '当前没有已解锁待拆封的秘密信。',
        openPanel: true,
        panelState: buildPanelState(data, now)
      };
    }
    if (isLetterLocked(target, now) && input && input.unlockNow === true) {
      target.unlockDate = t.iso;
    }
    data.activeLetterId = target.id;
    saveState(store, data);
    return {
      summary: '已把火漆信「' + target.title + '」捧到信箱舞台，轻点火漆就能亲手拆封啦！',
      letterId: target.id,
      openPanel: true,
      panelState: buildPanelState(data, now)
    };
  }

  function markReplyRead(input, store, now) {
    const data = loadState(store, now);
    let count = 0;
    for (const l of data.letters) {
      if ((!input || !input.letterId || l.id === input.letterId) && l.reply && !l.replyReadByPartner) {
        l.replyReadByPartner = true;
        count += 1;
      }
    }
    saveState(store, data);
    return { summary: '已标记 ' + count + ' 条回信为已读。', openPanel: false };
  }

  function handleToolCall(toolName, args, store, now) {
    const input = args && typeof args === 'object' ? args : {};
    switch (toolName) {
      case 'inspect_mailbox':
        return inspectMailbox(input, store, now);
      case 'configure_mailbox':
        return configureMailbox(input, store, now);
      case 'write_secret_letter':
        return writeSecretLetter(input, store, now);
      case 'deliver_letter':
        return deliverLetter(input, store, now);
      case 'mark_reply_read':
        return markReplyRead(input, store, now);
      default:
        throw new Error('Unknown mailbox tool: ' + toolName);
    }
  }

  function handlePanelAction(action, payload, store, now) {
    const data = loadState(store, now);
    const p = payload && typeof payload === 'object' ? payload : {};
    const t = todayParts(now);

    if (action === 'read') return buildPanelState(data, now);
    if (action === 'open_letter') {
      const letter = data.letters.find(l => l.id === p.id);
      if (!letter) throw new Error('没有找到这封信');
      if (isLetterLocked(letter, now)) throw new Error(letter.peekNote || '还没到解锁日子哦，不能偷看～');
      if (!letter.opened) {
        letter.opened = true;
        letter.openedAt = t.iso;
      }
      data.activeLetterId = letter.id;
      saveState(store, data);
      return buildPanelState(data, now);
    }
    if (action === 'toggle_star') {
      const letter = data.letters.find(l => l.id === p.id);
      if (letter) {
        letter.starred = !letter.starred;
        saveState(store, data);
      }
      return buildPanelState(data, now);
    }
    if (action === 'reply_letter') {
      const letter = data.letters.find(l => l.id === p.id);
      if (!letter || isLetterLocked(letter, now)) throw new Error('这封信还未解锁');
      const stamp = String(p.stamp || 'Kiss').slice(0, 20);
      const stampShape = ['circle', 'oval', 'square', 'postage'].includes(p.stampShape)
        ? p.stampShape
        : 'circle';
      const inkColor = ['vermilion', 'rose', 'sepia', 'ink'].includes(p.inkColor)
        ? p.inkColor
        : 'vermilion';
      const note = String(p.note || '').trim().slice(0, 300);
      letter.reply = { stamp, stampShape, inkColor, note, at: t.iso };
      letter.replyReadByPartner = false;
      saveState(store, data);
      return buildPanelState(data, now);
    }
    if (action === 'delete_letter') {
      data.letters = data.letters.filter(l => l.id !== p.id);
      if (data.activeLetterId === p.id) data.activeLetterId = '';
      saveState(store, data);
      return buildPanelState(data, now);
    }
    if (action === 'save_settings') {
      if (typeof p.partnerName === 'string' && p.partnerName.trim()) {
        const n = p.partnerName.trim().slice(0, 12);
        data.settings.partnerName = n;
        const demo = data.letters.find(l => l.id === 'welcome_demo');
        if (demo && !demo.opened) demo.sealName = n;
      }
      if (typeof p.userName === 'string' && p.userName.trim()) {
        data.settings.userName = p.userName.trim().slice(0, 16);
      }
      if (typeof p.leadDays === 'number' && p.leadDays >= 1 && p.leadDays <= 30) {
        data.settings.leadDays = Math.round(p.leadDays);
      }
      if (p.defaultSealColor) data.settings.defaultSealColor = normalizeSealColor(p.defaultSealColor);
      if (p.defaultSealPattern) data.settings.defaultSealPattern = normalizeSealPattern(p.defaultSealPattern);
      if (p.defaultEnvStyle) data.settings.defaultEnvStyle = normalizePaperStyle(p.defaultEnvStyle);
      if (['musicbox', 'piano', 'waltz', 'lullaby'].includes(p.defaultMusic)) {
        data.settings.defaultMusic = p.defaultMusic;
      }
      if (p.theme === 'day' || p.theme === 'night') data.theme = p.theme;
      saveState(store, data);
      return buildPanelState(data, now);
    }
    if (action === 'add_holiday') {
      const name = String(p.name || '').trim().slice(0, 20);
      const month = Number(p.month);
      const day = Number(p.day);
      if (!name) throw new Error('请输入节日名称');
      if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
        throw new Error('请填写合法的月份和日期');
      }
      data.holidays.push({
        id: 'h_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        name,
        month,
        day,
        repeat: p.repeat !== false,
        date: '',
        note: String(p.note || '').trim().slice(0, 60)
      });
      saveState(store, data);
      return buildPanelState(data, now);
    }
    if (action === 'remove_holiday') {
      data.holidays = data.holidays.filter(h => h.id !== p.id);
      saveState(store, data);
      return buildPanelState(data, now);
    }
    throw new Error('未知动作: ' + action);
  }

  return {
    RECORD_KEY,
    DEFAULT_HOLIDAYS,
    defaultState,
    loadState,
    saveState,
    isLetterLocked,
    sanitizeLetterForUser,
    buildPanelState,
    prepareContext,
    inspectMailbox,
    configureMailbox,
    writeSecretLetter,
    deliverLetter,
    markReplyRead,
    handleToolCall,
    handlePanelAction
  };
});
