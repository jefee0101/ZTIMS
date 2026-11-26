/* Analytics pages: the officer's (admin/admin_insights.html) and the
 * manager's (resort/resort_analytics.html). Plain global (window.ztimsAnalytics),
 * like the other shared scripts. Needs acc-common.js (api, download, esc).
 *
 * Everything shown comes from /api/analytics/* (analytics.js), which decides
 * what the signed-in account may read. Hiding a part of this page is never a
 * control. The page only draws what the server worked out:
 *  - accommodation arrivals, attraction visits and room requests in separate
 *    tabs and charts, never added together, never called unique visitors;
 *  - a month nobody reported is drawn as a gap with "Not reported", never 0;
 *    a period with only part of its reports is hatched and named "partial";
 *  - every chart has a "Show as a table" with the same numbers;
 *  - the Excel file is the server's, from the same functions.
 * Colours: one hue (the burnt-orange text token, tangerine in dark mode);
 * last year a dashed grey line; partial hatched; unknown hatched grey.
 */
(function () {
    const CAT = { BEACH: 'Beach & Sea', DIVING: 'Diving & Snorkeling', NATURE: 'Nature', ADVENTURE: 'Adventure', CULTURE: 'Culture & Heritage', FAITH: 'Faith', LEISURE: 'Leisure & Recreation' };
    const SECTIONS = [['philippine', 'Philippine residents'], ['foreign', 'Non-Philippine residents'], ['overseas_filipino', 'Overseas Filipinos'], ['unspecified', 'Residence unspecified']];
    const CLASSES = [['zamboanguita', 'Zamboanguita'], ['negrosOriental', 'Rest of Negros Oriental'], ['otherProvince', 'Other Philippine provinces'], ['foreign', 'Foreign countries']];
    const STATUS = [['requested', 'Waiting for an answer'], ['confirmed', 'Confirmed'], ['checked_in', 'Checked in'], ['completed', 'Stayed'], ['no_show', 'No-show'], ['declined', 'Declined'], ['expired', 'Expired'], ['cancelled', 'Cancelled']];
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let uid = 0, GEO = { l: 52 / 720, r: 10 / 720 };

    const A = () => window.ztimsAcc;
    const esc = v => A().esc(v);
    const nf = v => (v == null ? '–' : Number(v).toLocaleString('en-US'));
    const dec = (v, d = 1) => (v == null ? '–' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
    const pctOf = v => (v == null ? '–' : `${(v * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`);
    const plural = (k, one, many) => `${nf(k)} ${k === 1 ? one : (many || one + 's')}`;
    const manilaToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
    const lastDayOf = key => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    const catName = c => CAT[c] || c;

    /* ---- small parts ---------------------------------------------------------- */
    const loading = text => `<div class="ax-state" role="status"><span class="ax-spin" aria-hidden="true"></span>${esc(text || 'Loading…')}</div>`;
    const failed = (message, retry) => `<div class="ztims-empty tone-danger ax-state--error" role="alert"><span class="material-symbols-outlined" aria-hidden="true">error</span><span>${esc(message)}</span>${retry ? '<button type="button" class="pg-btn pg-btn--plain" data-retry>Try again</button>' : ''}</div>`;
    const empty = (text, icon = 'info') => `<div class="ztims-empty"><span class="material-symbols-outlined" aria-hidden="true">${icon}</span><span>${text}</span></div>`;
    const pill = (tone, text) => `<span class="tone-pill ${tone} rounded-pill">${text}</span>`;
    const card = (title, body, opts = {}) => `<section class="ax-card${opts.wide ? ' ax-card--wide' : ''}"${opts.id ? ` id="${opts.id}"` : ''} aria-labelledby="ax-h-${++uid}">
        <header class="ax-card__head"><h3 id="ax-h-${uid}">${title}</h3>${opts.badge || ''}</header>${body}${opts.foot ? `<p class="ax-note">${opts.foot}</p>` : ''}</section>`;
    const table = (head, rows, caption) => `<details class="ax-table"><summary>Show as a table</summary><div class="ax-scroll"><table class="ztims-table"><caption class="sr-only">${esc(caption || '')}</caption><thead><tr>${head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => (i ? `<td class="num">${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    const tile = (label, value, note, tone) => `<div class="stat-tile ax-tile${tone ? ' ' + tone : ''}"><p>${label}</p><p>${value}</p>${note ? `<p class="text-support">${note}</p>` : ''}</div>`;
    /* "What the figures say": plain sentences written from the same numbers the
       charts show. Nothing here is typed by a person, and nothing is guessed:
       a sentence is left out when its numbers are missing or incomplete. */
    const insights = lines => {
        const list = lines.filter(Boolean);
        return list.length ? `<section class="ax-card ax-card--wide ax-insights" aria-labelledby="ax-h-${++uid}"><header class="ax-card__head"><h3 id="ax-h-${uid}"><span class="material-symbols-outlined" aria-hidden="true">lightbulb</span>What the figures say</h3></header><ul>${list.map(l => `<li>${l}</li>`).join('')}</ul></section>` : '';
    };
    const DAY_NAME = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
    const dayLong = d => { const t = new Date(d + 'T00:00:00Z'); return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][t.getUTCDay()]}, ${MON[t.getUTCMonth()]} ${t.getUTCDate()}, ${t.getUTCFullYear()}`; };
    const weekLabel = w => `${MON[+w.start.slice(5, 7) - 1]} ${+w.start.slice(8)} to ${MON[+w.end.slice(5, 7) - 1]} ${+w.end.slice(8)}, ${w.end.slice(0, 4)}`;
    const listNames = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
    /* The busiest weekday, when at least two weekdays have recorded days. */
    function weekdaySentence(weekdays, unit) {
        const rec = weekdays.filter(w => w.mean != null);
        if (rec.length < 2) return '';
        const top = Math.max(...rec.map(w => w.mean)), best = rec.filter(w => Math.abs(w.mean - top) < 1e-9).map(w => DAY_NAME[w.weekday]);
        const low = Math.min(...rec.map(w => w.mean)), worst = rec.filter(w => Math.abs(w.mean - low) < 1e-9).map(w => DAY_NAME[w.weekday]);
        if (top === low) return `${unit[0].toUpperCase() + unit.slice(1)} were spread evenly across the week.`;
        return `${listNames(best)} ${best.length > 1 ? 'are' : 'is'} the busiest day of the week, with about ${dec(top)} ${unit} a day on average; ${listNames(worst)} ${worst.length > 1 ? 'are' : 'is'} the quietest (${dec(low)}).`;
    }
    function weekendSentence(w, unit) {
        if (!w || w.weekend.mean == null || w.weekday.mean == null) return '';
        const we = w.weekend.mean, wd = w.weekday.mean;
        if (Math.abs(we - wd) < 0.05) return `Weekends (Friday to Sunday) and weekdays were about as busy, with about ${dec(we)} ${unit} a day.`;
        return `${we > wd ? 'Weekends' : 'Weekdays'} were busier: about ${dec(we)} ${unit} a day from Friday to Sunday, against ${dec(wd)} from Monday to Thursday.`;
    }
    const weekSentence = (bw, unit) => (bw && bw.peak ? `The busiest week was ${weekLabel(bw.peak)}, with ${plural(bw.peak.value, unit.replace(/s$/, ''), unit)}${bw.low && bw.ranked > 1 ? `; the quietest full week was ${weekLabel(bw.low)} (${nf(bw.low.value)})` : ''}.` : '');
    /* The year-earlier comparison over the periods complete in both years. */
    function compareSentence(cmp, unit) {
        if (!cmp) return '';
        const ok = cmp.periods.filter(c => c.comparable);
        if (!ok.length) return `No period can be compared with a year earlier yet, because a period counts only when all its reports are in, this year and last.`;
        const cur = ok.reduce((a, c) => a + c.current, 0), prev = ok.reduce((a, c) => a + c.previous, 0), diff = cur - prev;
        const span = ok.length === cmp.periods.length ? 'the same periods' : `the ${plural(ok.length, 'period')} with complete reports in both years`;
        return diff === 0 ? `Over ${span}, ${unit} were the same as a year earlier (${nf(cur)}).`
            : `Over ${span}, ${unit} were <b>${nf(Math.abs(diff))} ${diff > 0 ? 'higher' : 'lower'}</b> than a year earlier (${nf(cur)} against ${nf(prev)}).`;
    }

    function shortLabel(p, multiYear) {
        if (/^\d{4}-\d{2}$/.test(p.key)) { const [y, m] = p.key.split('-'); return multiYear ? `${MON[+m - 1]} ’${y.slice(2)}` : MON[+m - 1]; }
        if (/Q\d$/.test(p.key)) return p.label.replace(' ', ' ');
        return p.label;
    }
    const periodState = p => (p.future ? 'future' : !p.figures ? 'none' : p.complete ? 'complete' : 'partial');
    const STATE_TEXT = { complete: 'Complete', partial: 'Some reports missing', none: 'Not reported', future: 'Not yet' };

    /* A column chart over periods. values[i] null = nothing reported (a gap with a mark, never a 0 bar). */
    function columns(periods, value, opts = {}) {
        const narrow = window.innerWidth < 640, W = narrow ? 380 : 720, H = narrow ? 230 : 250, m = { l: narrow ? 38 : 52, r: narrow ? 6 : 10, t: 14, b: 34 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
        GEO = { l: m.l / W, r: m.r / W };
        const vals = periods.map(value), cmp = opts.compare || null;
        const max = Math.max(1, ...vals.filter(v => v != null), ...(cmp || []).filter(v => v != null));
        const step = niceStep(max / 4), top = Math.ceil(max / step) * step;
        const y = v => m.t + ih - (v / top) * ih, bw = iw / periods.length, gap = Math.min(10, bw * 0.22);
        const multi = new Set(periods.map(p => p.key.slice(0, 4))).size > 1, every = Math.ceil(periods.length / (narrow ? 6 : (opts.maxLabels || 12)));
        const pid = 'axh' + (++uid);
        let s = `<svg class="ax-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label)}"><defs><pattern id="${pid}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="ax-hatch-bg"/><line x1="0" y1="0" x2="0" y2="6" class="ax-hatch-line"/></pattern></defs>`;
        for (let t = 0; t <= top + 1e-9; t += step) s += `<line class="ax-grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax-axis" x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${compact(t)}</text>`;
        periods.forEach((p, i) => {
            const v = vals[i], w = Math.min(bw - gap, 72), x = m.l + bw * i + (bw - w) / 2, st = periodState(p);
            const words = `${p.label}: ${v == null ? STATE_TEXT[st === 'complete' || st === 'partial' ? 'none' : st] : nf(v) + ' ' + opts.unit + (st === 'partial' ? ' (partial)' : '')}${cmp && cmp[i] != null ? `; a year earlier ${nf(cmp[i])}` : ''}`;
            s += `<g class="ax-col" tabindex="0" aria-label="${esc(words)}"><title>${esc(words)}</title>`;
            if (v != null) s += `<rect class="ax-bar${st === 'partial' ? ' ax-bar--partial' : ''}" x="${x}" y="${y(v)}" width="${w}" height="${Math.max(v > 0 ? 1.5 : 0, m.t + ih - y(v))}" ${st === 'partial' ? `fill="url(#${pid})"` : ''}/>`;
            if (v === 0) s += `<line class="ax-zero" x1="${x}" x2="${x + w}" y1="${m.t + ih - 1}" y2="${m.t + ih - 1}"/>`;
            if (v == null && st === 'none') s += `<rect class="ax-gap" x="${x}" y="${m.t + ih - 14}" width="${w}" height="14"/>`;
            s += `<rect x="${m.l + bw * i}" y="${m.t}" width="${bw}" height="${ih}" fill="transparent"/></g>`;
            if (i % every === 0) s += `<text class="ax-axis" x="${m.l + bw * (i + 0.5)}" y="${H - 12}" text-anchor="middle">${esc(shortLabel(p, multi))}</text>`;
        });
        if (cmp && cmp.some(v => v != null)) {
            let d = '', pen = false;
            cmp.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${m.l + bw * (i + 0.5)} ${y(v)}`; pen = true; });
            s += `<path class="ax-cmp" d="${d}"/>`;
            cmp.forEach((v, i) => { if (v != null) s += `<circle class="ax-cmp-pt" cx="${m.l + bw * (i + 0.5)}" cy="${y(v)}" r="3.5"/>`; });
        }
        s += `<line class="ax-base" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/></svg>`;
        const legend = [`<span><i class="ax-key ax-key--solid"></i>${esc(opts.unitLabel || opts.unit)}</span>`];
        if (periods.some(p => periodState(p) === 'partial')) legend.push('<span><i class="ax-key ax-key--hatch"></i>Some reports missing</span>');
        if (periods.some(p => periodState(p) === 'none')) legend.push('<span><i class="ax-key ax-key--gap"></i>Not reported (not 0)</span>');
        if (cmp && cmp.some(v => v != null)) legend.push('<span><i class="ax-key ax-key--cmp"></i>A year earlier, comparable periods only</span>');
        return `<figure class="ax-figure">${s}<figcaption class="ax-legend">${legend.join('')}</figcaption></figure>`;
    }
    function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x || 1))); const f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
    function compact(v) { return v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k` : nf(Math.round(v * 100) / 100); }

    /* The coverage band under a monthly chart: how many places reported each period. */
    function coverageBand(periods, finalizedKey, expectedKey, extraKeys) {
        return `<div class="ax-cov" style="grid-template-columns:repeat(${periods.length}, minmax(0,1fr));margin-left:${(GEO.l * 100).toFixed(2)}%;margin-right:${(GEO.r * 100).toFixed(2)}%" aria-label="Reports in each period">${periods.map(p => {
            const c = p.coverage || {}, exp = c[expectedKey] || 0, fin = c[finalizedKey] || 0, extra = (extraKeys || []).reduce((a, k) => a + (c[k] || 0), 0);
            const st = p.future ? 'future' : !exp ? 'future' : fin === exp ? 'full' : fin + extra > 0 ? 'part' : 'none';
            const words = p.future ? `${p.label}: not yet` : !exp ? `${p.label}: no place expected` : `${p.label}: ${fin} of ${exp} finalized${extra ? `, ${extra} more submitted or in draft` : ''}`;
            return `<span class="ax-cov__cell ax-cov--${st}" title="${esc(words)}"><span class="sr-only">${esc(words)}</span><b aria-hidden="true">${p.future || !exp ? '' : `${fin}/${exp}`}</b></span>`;
        }).join('')}</div>`;
    }

    /* Horizontal bars, HTML. value null = shown as "Not reported", never as an empty bar of 0. */
    function hbars(items, unit) {
        const max = Math.max(1, ...items.map(i => i.value || 0));
        return `<ul class="ax-hbars">${items.map(i => `<li><span class="ax-hbars__label">${esc(i.label)}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span>
            <span class="ax-hbars__track">${i.value == null ? `<em>${esc(i.na || 'Not reported')}</em>` : `<span class="ax-hbars__bar${i.hatch ? ' ax-hatch' : ''}" style="width:${Math.max(i.value > 0 ? 1 : 0, (i.value / max) * 100)}%"></span>`}</span>
            <span class="ax-hbars__value">${i.value == null ? '–' : nf(i.value)}<span class="sr-only"> ${esc(unit)}</span></span></li>`).join('')}</ul>`;
    }
    /* One stacked bar for a whole (residence, sex). Unknown parts are hatched and named. */
    function stacked(parts, unit) {
        const total = parts.reduce((a, p) => a + (p.value || 0), 0);
        if (!total) return empty('Nothing recorded in these periods.');
        const shades = [1, 0.72, 0.5, 0.32];
        let k = 0;
        return `<div class="ax-stack" role="img" aria-label="${esc(parts.map(p => `${p.label} ${nf(p.value)}`).join(', '))} ${esc(unit)}">${parts.filter(p => p.value > 0).map(p => `<span class="${p.unknown ? 'ax-hatch ax-unknown' : 'ax-seg'}" style="width:${(p.value / total) * 100}%;${p.unknown ? '' : `opacity:${shades[Math.min(k++, 3)]}`}" title="${esc(p.label)}: ${nf(p.value)}"></span>`).join('')}</div>
            <ul class="ax-stack__legend">${(() => { let j = 0; return parts.map(p => `<li><i class="${p.unknown ? 'ax-key ax-key--unknown' : 'ax-key ax-key--solid'}" style="${p.unknown ? '' : `opacity:${shades[Math.min(j++, 3)]}`}"></i>${esc(p.label)} <b>${nf(p.value)}</b></li>`).join(''); })()}</ul>`;
    }
    /* Daily values with the 7-day average. */
    function daily(days, avg, unit) {
        const narrow = window.innerWidth < 640, W = narrow ? 380 : 720, H = narrow ? 210 : 200, m = { l: narrow ? 32 : 44, r: 8, t: 12, b: 28 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
        const max = Math.max(1, ...days.map(d => d.value || 0)), step = niceStep(max / 4), top = Math.ceil(max / step) * step;
        const y = v => m.t + ih - (v / top) * ih, bw = iw / days.length;
        let s = `<svg class="ax-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} per day with the 7-day average">`;
        for (let t = 0; t <= top + 1e-9; t += step) s += `<line class="ax-grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax-axis" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${compact(t)}</text>`;
        days.forEach((d, i) => {
            const words = `${d.date}: ${d.value == null ? (d.state === 'closed' ? 'closed' : d.state === 'future' || d.state === 'today' ? 'not yet' : d.state === 'before' ? 'before reporting started' : 'not recorded') : nf(d.value)}`;
            s += `<g><title>${esc(words)}</title>${d.value != null ? `<rect class="ax-bar ax-bar--day" x="${m.l + bw * i + bw * 0.15}" y="${y(d.value)}" width="${bw * 0.7}" height="${Math.max(d.value > 0 ? 1 : 0, m.t + ih - y(d.value))}"/>` : (d.state === 'missing' || d.state === 'scheduled') ? `<rect class="ax-gap" x="${m.l + bw * i + bw * 0.15}" y="${m.t + ih - 8}" width="${bw * 0.7}" height="8"/>` : ''}</g>`;
        });
        let dpath = '', pen = false;
        (avg || []).forEach((v, i) => { if (v == null) { pen = false; return; } dpath += `${pen ? 'L' : 'M'}${m.l + bw * (i + 0.5)} ${y(v)}`; pen = true; });
        if (dpath) s += `<path class="ax-avg" d="${dpath}"/>`;
        /* Labels are kept at least minGap apart, so a long range shows fewer of them
           (months only) instead of printing them over one another. */
        const minGap = narrow ? 42 : 46, candidates = days.map((d, i) => [d, i]).filter(([d]) => d.date.endsWith('-01') || (!narrow && d.date.endsWith('-15')));
        const ticks = []; let lastX = -Infinity;
        candidates.forEach(([d, i]) => {
            const x = m.l + bw * (i + 0.5);
            if (x - lastX >= minGap && x >= m.l + 14 && x <= W - m.r - 14) { ticks.push([d, i]); lastX = x; }
        });
        ticks.forEach(([d, i]) => { s += `<text class="ax-axis" x="${m.l + bw * (i + 0.5)}" y="${H - 8}" text-anchor="middle">${MON[+d.date.slice(5, 7) - 1]} ${+d.date.slice(8)}</text>`; });
        s += `<line class="ax-base" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/></svg>`;
        return `<figure class="ax-figure">${s}<figcaption class="ax-legend"><span><i class="ax-key ax-key--solid"></i>${esc(unit)} that day</span><span><i class="ax-key ax-key--avg"></i>7-day average (recorded days)</span><span><i class="ax-key ax-key--gap"></i>Not recorded</span></figcaption></figure>`;
    }

    const peakLine = (pl, unit) => {
        if (!pl || !pl.peak) return `<p class="ax-peak ax-peak--none"><span class="material-symbols-outlined" aria-hidden="true">info</span>No busiest or quietest period yet: no period has all its reports in.</p>`;
        const lbl = k => periodLabel(k);
        return `<div class="ax-peak"><p><span class="material-symbols-outlined" aria-hidden="true">trending_up</span><span>Peak</span><b>${esc(lbl(pl.peak.key))}</b> ${nf(pl.peak.value)} ${esc(unit)}</p>${pl.low ? `<p><span class="material-symbols-outlined" aria-hidden="true">trending_down</span><span>Low</span><b>${esc(lbl(pl.low.key))}</b> ${nf(pl.low.value)} ${esc(unit)}</p>` : ''}<p class="ax-note">Based on ${plural(pl.ranked, 'complete period')}.</p></div>`;
    };
    function periodLabel(key) {
        if (/^\d{4}-\d{2}$/.test(key)) { const [y, m] = key.split('-'); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m - 1]} ${y}`; }
        if (/Q\d$/.test(key)) return `Q${key.slice(-1)} ${key.slice(0, 4)}`;
        return key;
    }
    function totalNote(total, unitPlaces) {
        if (!total) return '';
        if (total.future) return 'Not yet';
        if (total.complete) return 'Every place reported';
        return `Partial: ${unitPlaces}`;
    }

    /* ---- the page ----------------------------------------------------------------- */
    function mount(root, opts) {
        const role = opts.role;                       // 'officer' | 'manager'
        const thisMonth = manilaToday().slice(0, 7);
        const S = { from: shiftMonth(thisMonth, -11), to: thisMonth, granularity: 'month', mode: 'official', compare: true, barangay: '', category: '', place: '', accMeasure: 'arrivals' };
        const cache = { places: null };
        const officer = role === 'officer';
        const spotId = () => (officer ? S.place : opts.spotId());

        const TABS = officer
            ? [['accommodation', 'Places to stay', 'hotel'], ['attractions', 'Attractions', 'attractions'], ['requests', 'Room requests', 'bed'], ['coverage', 'Reporting coverage', 'fact_check']]
            : [['accommodation', 'Arrivals and nights', 'hotel'], ['guests', 'Guests and stays', 'groups'], ...(opts.bookingActivity === false ? [] : [['requests', 'Room requests', 'bed']])];
        const tabFromHash = () => { const h = location.hash.slice(1); return TABS.some(t => t[0] === h) ? h : TABS[0][0]; };

        root.innerHTML = `
            <div class="ax-filters glass-panel" role="group" aria-label="Filters">
                <label><span class="field-label">From</span><input type="month" id="axFrom" class="field" value="${S.from}" max="${thisMonth}"/></label>
                <label><span class="field-label">To</span><input type="month" id="axTo" class="field" value="${S.to}" max="${thisMonth}"/></label>
                <label><span class="field-label">Group by</span><select id="axGran" class="field"><option value="month">Month</option><option value="quarter">Quarter</option><option value="year">Year</option></select></label>
                <div><span class="field-label" id="axModeLbl">Figures</span><div class="pg-seg" role="group" aria-labelledby="axModeLbl">
                    <button type="button" data-mode="official" aria-pressed="true">Finalized</button><button type="button" data-mode="operational" aria-pressed="false">Include submitted and draft</button></div></div>
                ${officer ? `<label><span class="field-label">Barangay</span><select id="axBrgy" class="field"><option value="">All barangays</option></select></label>
                <label><span class="field-label">Category</span><select id="axCat" class="field"><option value="">All categories</option>${Object.entries(CAT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
                <label><span class="field-label">Place</span><select id="axPlace" class="field"><option value="">All places</option></select></label>` : ''}
                <label class="ax-check"><input type="checkbox" id="axCmp" checked/> <span>Compare with a year earlier</span></label>
            </div>
            <p id="axSource" class="ax-source" aria-live="polite"></p>
            <div class="flex flex-wrap gap-1 border-b border-outline-variant/40" role="tablist" aria-label="Analytics">${TABS.map(t => `<button type="button" role="tab" class="settings-tab" id="axTab-${t[0]}" aria-controls="axPanel-${t[0]}" aria-selected="false" data-tab="${t[0]}"><span class="material-symbols-outlined" aria-hidden="true">${t[2]}</span>${t[1]}</button>`).join('')}</div>
            ${TABS.map(t => `<div role="tabpanel" id="axPanel-${t[0]}" aria-labelledby="axTab-${t[0]}" class="ax-panel" hidden></div>`).join('')}`;

        const $ = id => root.querySelector('#' + id);
        let tab = tabFromHash(), seq = 0;

        function params(extra) {
            const q = new URLSearchParams({ from: S.from, to: S.to, granularity: S.granularity, mode: S.mode });
            if (S.compare) q.set('compare', 'previous-year');
            if (officer) { if (S.barangay) q.set('barangay', S.barangay); if (S.category) q.set('category', S.category); }
            if (spotId()) q.set('spotId', spotId());
            Object.entries(extra || {}).forEach(([k, v]) => (v == null ? q.delete(k) : q.set(k, v)));
            return q.toString();
        }
        function sourceLine() {
            $('axSource').innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${S.mode === 'official' ? 'verified' : 'pending'}</span>${S.mode === 'official'
                ? '<b>Finalized reports only.</b> Reports not yet finalized are left out.'
                : '<b>Includes reports not yet finalized.</b> These can still change.'}`;
        }

        function selectTab(name, focus) {
            tab = name;
            TABS.forEach(([t]) => { const on = t === name; $('axTab-' + t).setAttribute('aria-selected', String(on)); $('axTab-' + t).tabIndex = on ? 0 : -1; $('axPanel-' + t).hidden = !on; });
            if (focus) $('axTab-' + name).focus();
            if (location.hash.slice(1) !== name) history.replaceState(null, '', '#' + name);
            draw();
        }
        root.querySelector('[role=tablist]').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) selectTab(b.dataset.tab); });
        root.querySelector('[role=tablist]').addEventListener('keydown', e => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            const i = TABS.findIndex(t => t[0] === tab), n = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
            e.preventDefault(); selectTab(TABS[n][0], true);
        });
        window.addEventListener('hashchange', () => { const t = tabFromHash(); if (t !== tab) selectTab(t); });

        function onFilters() {
            let f = $('axFrom').value, t = $('axTo').value;
            if (!f || !t) return;
            if (f > t) { [f, t] = [t, f]; $('axFrom').value = f; $('axTo').value = t; }
            S.from = f; S.to = t; S.granularity = $('axGran').value; S.compare = $('axCmp').checked;
            if (officer) { S.barangay = $('axBrgy').value; S.category = $('axCat').value; S.place = $('axPlace').value; }
            draw();
        }
        ['axFrom', 'axTo', 'axGran', 'axCmp', 'axBrgy', 'axCat', 'axPlace'].forEach(id => { const el = $(id); if (el) el.addEventListener('change', onFilters); });
        root.querySelector('.pg-seg').addEventListener('click', e => {
            const b = e.target.closest('[data-mode]'); if (!b) return;
            S.mode = b.dataset.mode; root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw();
        });

        /* The place, barangay lists (officer): from the places the server lets this account read. */
        async function loadPlaceLists() {
            if (!officer || cache.places) return;
            const q = `from=${S.to}&to=${S.to}`;
            const [acc, att] = await Promise.all([A().api(`/analytics/accommodation/places?${q}`), A().api(`/analytics/attractions/places?${q}`)]);
            cache.places = { acc: acc.byPlace.map(x => x.place), att: att.byPlace.map(x => x.place) };
            const brgys = [...new Set([...cache.places.acc, ...cache.places.att].map(p => p.barangay).filter(Boolean))].sort();
            brgys.forEach(b => $('axBrgy').add(new Option(b, b)));
            const sel = $('axPlace');
            [['Places to stay', cache.places.acc], ['Attractions', cache.places.att]].forEach(([label, list]) => {
                if (!list.length) return;
                const g = document.createElement('optgroup'); g.label = label;
                list.forEach(p => g.appendChild(new Option(p.name, p._id)));
                sel.appendChild(g);
            });
        }
        const placeKind = id => (!cache.places || !id ? null : cache.places.acc.some(p => p._id === id) ? 'acc' : cache.places.att.some(p => p._id === id) ? 'att' : null);

        async function draw() {
            const my = ++seq, panel = $('axPanel-' + tab);
            sourceLine();
            panel.innerHTML = loading();
            try {
                await loadPlaceLists();
                const html = await (VIEWS[tab])();
                if (my !== seq) return;
                panel.innerHTML = html;
                panel.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => exportXlsx(b)));
                panel.querySelectorAll('[data-measure]').forEach(b => b.addEventListener('click', () => { S.accMeasure = b.dataset.measure; draw(); }));
            } catch (e) {
                if (my !== seq || e.status === 401) return;
                panel.innerHTML = failed(e.status === 0 ? e.message : e.status === 403 ? 'This account cannot read these figures.' : e.message || 'The figures could not be loaded.', true);
                const r = panel.querySelector('[data-retry]'); if (r) r.addEventListener('click', draw);
            }
        }
        async function exportXlsx(btn) {
            btn.disabled = true;
            try { await A().download(`/analytics/${btn.dataset.export}/export.xlsx?${params()}`, `analytics_${btn.dataset.export}.xlsx`); }
            catch (e) { if (window.showToast) showToast(e.message, 'error'); }
            finally { btn.disabled = false; }
        }
        const exportBtn = domain => `<button type="button" class="pg-btn pg-btn--plain ax-export" data-export="${domain}"><span class="material-symbols-outlined" aria-hidden="true">download</span>Excel</button>`;

        /* ---- accommodation --------------------------------------------------------- */
        const ACC_MEASURES = [['arrivals', 'Arrivals', 'arrivals'], ['guestNights', 'Guest nights', 'guest nights'], ['roomNightsOccupied', 'Room-nights occupied', 'room-nights']];
        /* A residence row as a place: the DOT's Philippine rows are named by nationality. */
        const placeOf = c => (c.section === 'philippine' ? `${c.name.replace(/ nationality$/i, '')} residents of the Philippines` : c.name);
        const rangeText = () => (S.from === S.to ? periodLabel(S.from) : `${periodLabel(S.from)} to ${periodLabel(S.to)}`);
        async function viewAccommodation() {
            if (officer && placeKind(S.place) === 'att') return empty('The place chosen is an attraction. Choose a place to stay, or All places.');
            const d = await A().api(`/analytics/accommodation?${params()}`);
            if (!d.places) return empty(officer ? 'No private place to stay matches these filters.' : 'This enterprise is not a private place to stay.');
            const t = d.total, f = t.figures, measure = ACC_MEASURES.find(x => x[0] === S.accMeasure) || ACC_MEASURES[0];
            const partialNote = 'some places have not reported';
            const tiles = `<div class="stat-tiles ax-tiles">
                ${tile('Guest arrivals', f ? nf(f.arrivals) : '–', f ? (t.complete ? 'All reports in' : `Partial: ${partialNote}`) : 'No reports yet', !f || !t.complete ? 'ax-tile--partial' : '')}
                ${tile('Guest nights', f ? nf(f.guestNights) : '–', f ? 'nights spent by all guests' : '')}
                ${tile('Occupancy rate', f ? pctOf(t.rates.occupancyRate) : '–', f ? `${nf(f.roomNightsOccupied)} of ${nf(f.roomNightsAvailable)} room-nights used` : '')}
                ${tile('Average length of stay', f && t.rates.averageLengthOfStay != null ? `${dec(t.rates.averageLengthOfStay)} nights` : '–', '')}
            </div>`;
            const cmp = d.comparison && d.comparison.find(c => c.measure === measure[0]);
            const cmpArr = d.comparison && d.comparison.find(c => c.measure === 'arrivals');
            const chart = columns(d.periods, p => (p.figures ? p.figures[measure[0]] : null), { unit: measure[2], unitLabel: measure[1], label: `${measure[1]} per ${S.granularity} at private places to stay`, compare: cmp ? cmp.periods.map(c => (c.comparable ? c.previous : null)) : null });
            const switcher = `<div class="pg-seg ax-measure" role="group" aria-label="Measure">${ACC_MEASURES.map(x => `<button type="button" data-measure="${x[0]}" aria-pressed="${x[0] === measure[0]}">${x[1]}</button>`).join('')}</div>`;
            const rows = d.periods.map(p => [esc(p.label), p.figures ? nf(p.figures.arrivals) : '–', p.figures ? nf(p.figures.guestNights) : '–', p.figures ? nf(p.figures.roomNightsOccupied) : '–', p.figures ? nf(p.figures.roomNightsAvailable) : '–', p.rates ? pctOf(p.rates.occupancyRate) : '–', `${nf(p.coverage.finalized || 0)} of ${nf(p.coverage.expected || 0)}`, STATE_TEXT[periodState(p)]]);
            const trend = card(`${measure[1]} by ${S.granularity}`, switcher + chart + coverageBand(d.periods, 'finalized', 'expected', S.mode === 'operational' ? ['submitted'] : []) +
                `<p class="ax-note">Below each bar: reports finalized out of reports expected.</p>` +
                table(['Period', 'Arrivals', 'Guest nights', 'Room-nights occupied', 'Room-nights available', 'Occupancy', 'Finalized', 'State'], rows, 'Accommodation by period'),
                { wide: true, badge: exportBtn('accommodation') });
            const peak = card('Peak and low', peakLine(d.peakLow.arrivals, 'arrivals') + (cmp ? compareSummary(cmp) : ''), {});
            const res = f ? stacked(SECTIONS.map(([k, label]) => ({ label, value: f.residence[k] || 0, unknown: k === 'unspecified' })), 'arrivals') : empty('Nothing reported in this range.');
            const sex = f ? stacked([{ label: 'Male', value: f.sex.male }, { label: 'Female', value: f.sex.female }], 'arrivals') : empty('Nothing reported in this range.');
            const demo = card('Where guests live', res + (f ? table(['Residence', 'Arrivals'], SECTIONS.map(([k, l]) => [l, nf(f.residence[k] || 0)]), 'Arrivals by residence') : ''), {}) +
                card('Guests by sex', sex + (f ? table(['Sex', 'Arrivals'], [['Male', nf(f.sex.male)], ['Female', nf(f.sex.female)]], 'Arrivals by sex') : ''), {});

            /* The Tourist Influx Report figures: arrivals month by month beside the same
               month a year earlier, and arrivals by country of residence. */
            const influxRows = d.periods.map((p, i) => {
                const c = cmpArr ? cmpArr.periods[i] : null;
                return `<tr><th scope="row">${esc(p.label)}</th><td class="num">${p.figures ? nf(p.figures.arrivals) : '–'}</td>${cmpArr ? `<td class="num">${c && c.previous != null ? nf(c.previous) : '–'}</td><td class="num">${c && c.comparable ? `${c.difference > 0 ? '+' : ''}${nf(c.difference)}` : '–'}</td>` : ''}<td>${STATE_TEXT[periodState(p)]}</td></tr>`;
            }).join('');
            const influx = card('Tourist Influx Report: arrivals by ' + (S.granularity === 'month' ? 'month' : S.granularity), `<div class="ax-scroll"><table class="ztims-table"><caption class="sr-only">Tourist Influx Report arrivals by period</caption><thead><tr><th scope="col">Period</th><th scope="col" class="num">Arrivals</th>${cmpArr ? '<th scope="col" class="num">A year earlier</th><th scope="col" class="num">Difference</th>' : ''}<th scope="col">Reports</th></tr></thead><tbody>${influxRows}</tbody></table></div>`,
                { wide: true, foot: cmpArr ? 'The difference is shown only when the period is complete in both years.' : 'Tick “Compare with a year earlier” to see last year beside each period.' });
            const bc = d.byCountry || { current: [], previous: null };
            const prevHas = bc.previous && bc.previous.length > 0, prevMap = new Map((bc.previous || []).map(c => [c.code, c.arrivals]));
            const countries = card('Arrivals by country of residence', bc.current.length
                ? hbars(bc.current.slice(0, 10).map(c => ({ label: c.name, value: c.arrivals })), 'arrivals') +
                  table(['Country of residence', 'Arrivals', ...(bc.previous ? ['A year earlier'] : [])], bc.current.map(c => [esc(c.name), nf(c.arrivals), ...(bc.previous ? [prevHas ? nf(prevMap.get(c.code) || 0) : '–'] : [])]), 'Arrivals by country of residence')
                : empty('No arrivals reported in this range.'), { foot: 'From the same reports as the totals above; the rows of the Tourist Influx Report.' });

            /* What the figures say. */
            const where = officer ? (S.place ? 'this place to stay' : plural(d.places, 'private place to stay', 'private places to stay')) : 'your enterprise';
            const pl = d.peakLow.arrivals;
            const top = bc.current.slice(0, 3);
            const cmpAll = cmpArr && cmpArr.periods.length && cmpArr.periods.every(c => c.comparable);
            const lines = [
                f ? `From ${esc(rangeText())}, <b>${nf(f.arrivals)}</b> guests arrived at ${esc(where)} and spent ${nf(f.guestNights)} nights${t.complete ? '' : '. Some reports are still missing, so these totals are not final'}.` : `No report for ${esc(rangeText())} is in yet${S.mode === 'official' ? ' (only finalized reports are counted here)' : ''}.`,
                pl && pl.peak && pl.ranked > 1 ? `${esc(periodLabel(pl.peak.key))} had the most arrivals (${nf(pl.peak.value)})${pl.low ? `, and ${esc(periodLabel(pl.low.key))} the fewest (${nf(pl.low.value)})` : ''}.` : '',
                compareSentence(cmpArr, 'arrivals'),
                f && t.rates.occupancyRate != null ? `Rooms were ${pctOf(t.rates.occupancyRate)} occupied${t.rates.averageLengthOfStay != null ? `, and guests stayed ${dec(t.rates.averageLengthOfStay)} nights on average` : ''}.` : '',
                top.length ? `Most guests came from ${listNames(top.map(c => `${esc(placeOf(c))} (${nf(c.arrivals)})`))}.` : '',
                f && f.arrivals ? `${nf((f.residence.foreign || 0) + (f.residence.overseas_filipino || 0))} of the ${nf(f.arrivals)} guests live outside the Philippines${f.residence.overseas_filipino ? `, ${nf(f.residence.overseas_filipino)} of them overseas Filipinos` : ''}.` : '',
                top.length && cmpAll && prevHas ? `${esc(placeOf(top[0]))} sent ${nf(top[0].arrivals)} guests, against ${nf(prevMap.get(top[0].code) || 0)} in the same ${S.granularity === 'year' ? 'year' : 'months'} a year earlier.` : ''
            ];
            let breakdown = '', stay = null;
            if (officer && !S.place) {
                const b = await A().api(`/analytics/accommodation/places?${params({ granularity: null, compare: null })}`);
                breakdown = card('Arrivals by place', hbars(b.byPlace.map(x => ({ label: x.place.name, sub: x.place.barangay, value: x.value }))
                    .sort((x, y) => (y.value ?? -1) - (x.value ?? -1)), 'arrivals'), { foot: 'Choose a place under Place to see its busiest days and weeks.' }) +
                    card('By barangay', hbars(b.byBarangay.map(x => ({ label: x.key, sub: `${plural(x.placesWithFigures, 'place')} reported of ${x.places}`, value: x.value })), 'arrivals'), { foot: 'Grouped by the barangay where each place is.' });
                const ranked = b.byPlace.filter(x => x.value != null).sort((x, y) => y.value - x.value);
                if (ranked.length > 1) lines.push(`${esc(ranked[0].place.name)} received the most guests (${nf(ranked[0].value)}) among the places that reported.`);
            } else if (officer && S.place) {
                stay = await guestPatterns(S.place);
            }
            return tiles + `<div class="ax-grid">${insights(lines.concat(stay ? stay.lines : []))}${trend}${influx}${peak}${countries}${demo}${breakdown}${stay ? stay.cards : ''}</div>`;
        }
        function compareSummary(cmp) {
            const ok = cmp.periods.filter(c => c.comparable);
            if (!ok.length) return `<p class="ax-note ax-cmp-note">No period can be compared with a year earlier yet: ${esc((cmp.periods.find(c => c.reason) || {}).reason || 'both periods must be complete.')}</p>`;
            return `<ul class="ax-cmp-list">${ok.map(c => `<li><span>${esc(periodLabel(c.key))}</span><b>${c.difference > 0 ? '+' : ''}${nf(c.difference)}</b><span class="text-support">${nf(c.current)} against ${nf(c.previous)}</span></li>`).join('')}</ul>`;
        }

        /* ---- attractions (officer) ------------------------------------------------- */
        async function viewAttractions() {
            if (placeKind(S.place) === 'acc') return empty('The place chosen is a place to stay. Choose an attraction, or All places.');
            const d = await A().api(`/analytics/attractions?${params()}`);
            if (!d.places) return empty('No office attraction in reporting matches these filters.');
            const t = d.total, f = t.figures;
            const resKnown = f && f.residence ? CLASSES.reduce((a, [k]) => a + (f.residence[k] || 0), 0) : 0;
            const tiles = `<div class="stat-tiles ax-tiles">
                ${tile('Visits', f ? nf(f.visits) : '–', f ? (t.complete ? 'All reports in' : 'Partial: some attractions have not reported') : 'No reports yet', !f || !t.complete ? 'ax-tile--partial' : '')}
                ${tile('Dates counted', f ? nf(f.datesCounted) : '–', f ? `${plural(f.zeroDays, 'day')} with no visitors, ${nf(f.closedDays)} closed` : '')}
                ${tile('Residence recorded', f ? `${nf(resKnown)}` : '–', f ? `of ${nf(f.visits)} visits; ${nf(f.residenceUnrecorded)} not recorded` : '')}
                ${tile('Sex recorded', f && f.sex ? nf(f.sex.male + f.sex.female) : '–', f ? `of ${nf(f.visits)} visits; ${nf(f.sexUnrecorded)} not recorded` : '')}
            </div>`;
            const cmp = d.comparison && d.comparison[0];
            const chart = columns(d.periods, p => (p.figures ? p.figures.visits : null), { unit: 'visits', unitLabel: 'Visits', label: `Visits per ${S.granularity} at office attractions`, compare: cmp ? cmp.periods.map(c => (c.comparable ? c.previous : null)) : null });
            const rows = d.periods.map(p => [esc(p.label), p.figures ? nf(p.figures.visits) : '–', `${nf(p.coverage.finalized || 0)} of ${nf(p.coverage.expected || 0)}`, STATE_TEXT[periodState(p)]]);
            const trend = card(`Visits by ${S.granularity}`, chart + coverageBand(d.periods, 'finalized', 'expected', S.mode === 'operational' ? ['submitted', 'draft'] : []) +
                `<p class="ax-note">Below each bar: reports finalized out of reports expected. A person who visits two attractions is counted twice.</p>` +
                table(['Period', 'Visits', 'Finalized', 'State'], rows, 'Attraction visits by period'), { wide: true, badge: exportBtn('attractions') });
            const peak = card('Peak and low', peakLine(d.peakLow.visits, 'visits') + (cmp ? compareSummary(cmp) : ''));
            const res = f ? (f.residence ? stacked(CLASSES.map(([k, l]) => ({ label: l, value: f.residence[k] || 0 })).concat([{ label: 'Residence not recorded', value: f.residenceUnrecorded, unknown: true }]), 'visits')
                : empty('No residence was recorded in these periods.')) : empty('Nothing reported in this range.');
            const sex = f ? (f.sex ? stacked([{ label: 'Male', value: f.sex.male }, { label: 'Female', value: f.sex.female }, { label: 'Sex not recorded', value: f.sexUnrecorded, unknown: true }], 'visits')
                : empty('Sex was not recorded in these periods.')) : empty('Nothing reported in this range.');
            const demo = card('Where visitors live', res + (f && f.residence ? table(['Residence', 'Visits'], CLASSES.map(([k, l]) => [l, nf(f.residence[k])]).concat([['Not recorded', nf(f.residenceUnrecorded)]]), 'Visits by residence') : ''), {}) +
                card('Visitors by sex', sex, {});
            const pl = d.peakLow.visits;
            const topClass = f && f.residence && resKnown ? CLASSES.map(([k, l]) => [l, f.residence[k] || 0]).sort((a, b) => b[1] - a[1])[0] : null;
            const lines = [
                f ? `From ${esc(rangeText())}, office attractions recorded <b>${nf(f.visits)}</b> visits${t.complete ? '' : '. Some reports are still missing, so this total is not final'}.` : `No report for ${esc(rangeText())} is in yet.`,
                pl && pl.peak && pl.ranked > 1 ? `${esc(periodLabel(pl.peak.key))} had the most visits (${nf(pl.peak.value)})${pl.low ? `, and ${esc(periodLabel(pl.low.key))} the fewest (${nf(pl.low.value)})` : ''}.` : '',
                compareSentence(cmp, 'visits'),
                topClass ? `Of the ${nf(resKnown)} visits with residence recorded, the most came from ${esc(topClass[0].replace(/^Foreign countries$/, 'other countries'))} (${nf(topClass[1])}).` : ''
            ];
            let more = '';
            if (S.place) { const dd = await dailyPatterns(S.place); more = dd.cards; lines.push(...dd.lines); }
            else {
                const b = await A().api(`/analytics/attractions/places?${params({ granularity: null, compare: null })}`);
                more = card('Visits by attraction', hbars(b.byPlace.map(x => ({ label: x.place.name, sub: x.place.barangay, value: x.value })).sort((x, y) => (y.value ?? -1) - (x.value ?? -1)), 'visits'), { foot: 'Choose an attraction under Place to see its busiest days and weeks.' }) +
                    card('By category', hbars(b.byCategory.map(x => ({ label: catName(x.key), sub: `${plural(x.placesWithFigures, 'attraction')} reported of ${x.places}`, value: x.value })), 'visits'), { foot: 'An attraction can appear under more than one category.' }) +
                    card('By barangay', hbars(b.byBarangay.map(x => ({ label: x.key, sub: `${plural(x.placesWithFigures, 'attraction')} reported of ${x.places}`, value: x.value })), 'visits'), { foot: 'Grouped by the barangay where each attraction is.' });
                const ranked = b.byPlace.filter(x => x.value != null).sort((x, y) => y.value - x.value);
                if (ranked.length > 1) lines.push(`${esc(ranked[0].place.name)} was the most visited attraction (${nf(ranked[0].value)} visits).`);
            }
            return tiles + `<div class="ax-grid">${insights(lines)}${trend}${peak}${demo}${more}</div>`;
        }
        /* One attraction day by day: busiest weekday, week and day, weekend against weekdays. */
        async function dailyPatterns(id) {
            const today = manilaToday(), end = lastDayOf(S.to) < today ? lastDayOf(S.to) : today;
            let start = S.from + '-01';
            if (start < addDays(end, -89)) start = addDays(end, -89);
            const d = await A().api(`/analytics/attractions/daily?from=${start}&to=${end}&spotId=${encodeURIComponent(id)}`);
            const s = d.summary;
            const wk = d.weekdays.map(w => ({ label: w.weekday, sub: plural(w.days, 'day'), value: w.mean == null ? null : Math.round(w.mean * 10) / 10, na: 'No day recorded' }));
            const span = `${esc(periodLabel(start.slice(0, 7)))} ${+start.slice(8)} to ${esc(periodLabel(end.slice(0, 7)))} ${+end.slice(8)}`;
            const lines = [
                weekdaySentence(d.weekdays, 'visits'),
                weekendSentence(d.weekend, 'visits'),
                weekSentence(d.busiestWeek, 'visits'),
                d.peakLow.peak ? `The single busiest day was ${esc(dayLong(d.peakLow.peak.date))}, with ${nf(d.peakLow.peak.value)} visits.` : '',
                s.missing ? `${plural(s.missing, 'day')} in this span ${s.missing === 1 ? 'has' : 'have'} no record yet, so ${s.missing === 1 ? 'it is' : 'they are'} left out of these patterns.` : ''
            ].map(l => (l ? `<span class="ax-insights__place">${esc(d.place.name)}, ${span}:</span> ${l}` : ''));
            const cards = card(`${esc(d.place.name)} day by day`, `<p class="text-support">${span} · ${nf(s.visits)} visits on ${plural(s.recordedDays, 'recorded day')} · ${plural(s.missing, 'day')} not recorded · ${plural(s.closed, 'closed day')}</p>` +
                daily(d.days, d.rolling7, 'Visits') + (d.peakLow.peak ? `<p class="ax-note">Busiest day ${esc(d.peakLow.peak.date)} (${nf(d.peakLow.peak.value)}); quietest ${esc(d.peakLow.low ? d.peakLow.low.date : '–')} (${nf(d.peakLow.low ? d.peakLow.low.value : null)}).</p>` : ''), { wide: true }) +
                card('Average visits by weekday', hbars(wk, 'visits on average'), {}) + weekCards(d.weekend, d.busiestWeek, 'visits');
            return { lines, cards };
        }
        /* Weekend against weekdays, and the busiest and quietest full weeks. */
        function weekCards(w, bw, unit) {
            const split = w && (w.weekend.days || w.weekday.days)
                ? hbars([{ label: 'Weekend', sub: `Fri to Sun · ${plural(w.weekend.days, 'day')}`, value: w.weekend.mean == null ? null : Math.round(w.weekend.mean * 10) / 10, na: 'No day yet' },
                         { label: 'Weekdays', sub: `Mon to Thu · ${plural(w.weekday.days, 'day')}`, value: w.weekday.mean == null ? null : Math.round(w.weekday.mean * 10) / 10, na: 'No day yet' }], `${unit} a day on average`)
                : empty('No day recorded yet.');
            const weeks = bw && bw.peak
                ? `<ul class="ax-cmp-list"><li><span>Busiest week</span><b>${nf(bw.peak.value)}</b><span class="text-support">${esc(weekLabel(bw.peak))}</span></li>${bw.low ? `<li><span>Quietest week</span><b>${nf(bw.low.value)}</b><span class="text-support">${esc(weekLabel(bw.low))}</span></li>` : ''}</ul>`
                : empty('No full week (Monday to Sunday) recorded yet.');
            return card('Weekend and weekdays', split, { foot: `Average ${unit} a day.` }) + card('Busiest week', weeks, { foot: bw && bw.ranked ? `Out of ${plural(bw.ranked, 'full week')} (Monday to Sunday) with every day recorded.` : '' });
        }

        /* ---- one place to stay's guests and stays (the manager's tab; the officer's place) ---- */
        async function guestPatterns(id) {
            const today = manilaToday(), end = lastDayOf(S.to) < today ? lastDayOf(S.to) : today;
            let start = S.from + '-01'; if (start < addDays(end, -365)) start = addDays(end, -365);
            if (start > end) return { lines: [], cards: empty('Choose months that have started.'), tiles: '', warn: '' };
            const st = await A().api(`/analytics/accommodation/stays?from=${start}&to=${end}&spotId=${encodeURIComponent(id)}`);
            const a = st.arrivals, ls = st.lengthOfStay;
            const tiles = `<div class="stat-tiles ax-tiles">${tile('Guests arrived', nf(a.total), '')}${tile('Stays started', nf(ls.stays), '')}${tile('Typical stay', ls.median == null ? '–' : `${dec(ls.median, ls.median % 1 ? 1 : 0)} nights`, '')}${tile('Busiest day', a.peakLow.peak ? nf(a.peakLow.peak.value) : '–', a.peakLow.peak ? esc(a.peakLow.peak.date) : '')}</div>`;
            const wk = a.weekdays.map(w => ({ label: w.weekday, sub: plural(w.days, 'day'), value: w.mean == null ? null : Math.round(w.mean * 10) / 10, na: 'No day yet' }));
            const commonStay = ls.stays ? [...ls.buckets].sort((x, y) => y.stays - x.stays)[0] : null;
            const prefix = officer ? `<span class="ax-insights__place">${esc(st.place.name)}:</span> ` : '';
            const lines = [
                weekdaySentence(a.weekdays, 'guests arriving'),
                weekendSentence(a.weekend, 'guests arriving'),
                weekSentence(a.busiestWeek, 'guests'),
                a.peakLow.peak && a.peakLow.peak.value ? `The single busiest day was ${esc(dayLong(a.peakLow.peak.date))}, when ${plural(a.peakLow.peak.value, 'guest')} arrived.` : '',
                ls.stays ? `Most stays lasted ${commonStay.nights === '1' ? '1 night' : `${commonStay.nights} nights`} (${plural(commonStay.stays, 'stay')} of ${nf(ls.stays)}); the typical stay was ${dec(ls.median, ls.median % 1 ? 1 : 0)} nights.` : ''
            ].map(l => (l ? prefix + l : ''));
            const cards = card(`${officer ? esc(st.place.name) + ': arrivals' : 'Arrivals'} day by day`, daily(a.days, a.rolling7, 'Guests arriving'), { wide: true, foot: 'From the stay register, as it stands now.' }) +
                card('Arrivals by weekday', hbars(wk, 'guests on average'), {}) + weekCards(a.weekend, a.busiestWeek, 'guests arriving') +
                card('Length of stay', hbars(ls.buckets.map(b => ({ label: `${b.nights} night${b.nights === '1' ? '' : 's'}`, value: b.stays })), 'stays'), {});
            const warn = !st.reportingFrom ? `<div class="ztims-empty tone-warning ax-inline"><span class="material-symbols-outlined" aria-hidden="true">warning</span><span>${officer ? 'This place has' : 'Your enterprise has'} no reporting start month (Enterprise → Reporting), so days are not counted yet.</span></div>` : '';
            return { lines, cards, tiles, warn };
        }
        async function viewGuests() {
            const g = await guestPatterns(spotId());
            return g.warn + g.tiles + `<div class="ax-grid">${insights(g.lines)}${g.cards}</div>`;
        }

        /* ---- room requests --------------------------------------------------------- */
        let countries = null;
        async function viewRequests() {
            if (officer && placeKind(S.place) === 'att') return empty('Room requests are for places to stay.');
            if (!countries) countries = await fetch('/api/rooms/countries').then(r => (r.ok ? r.json() : [])).catch(() => []);
            const d = await A().api(`/analytics/reservations?${params({ granularity: null, compare: null, mode: null })}`);
            if (!d.places) return empty('No private place to stay matches these filters.');
            const t = d.total, by = t.byStatus || {};
            const kept = ['confirmed', 'checked_in', 'completed', 'no_show'].reduce((a, k) => a + (by[k] || 0), 0);
            const name = code => (countries.find(c => c.code === code) || {}).name || code;
            const tiles = `<div class="stat-tiles ax-tiles">${tile('Room requests', nf(t.requests), '')}${tile('Accepted', nf(kept), 'requests the place confirmed')}${tile('Room-nights reserved', nf(t.roomNightsReserved), 'from accepted requests')}${tile('Answered within', d.answerTimeHours.median == null ? '–' : `${dec(d.answerTimeHours.median)} hours`, `usual time, ${plural(d.answerTimeHours.requests, 'answered request')}`)}</div>`;
            const months = d.months.map(m => ({ key: m.key, label: periodLabel(m.key), figures: { n: m.requests }, complete: true, future: m.key > manilaToday().slice(0, 7), coverage: {} }));
            const ciw = d.checkInWeekdays || [];
            const busiestReq = d.months.filter(m => m.requests).sort((x, y) => y.requests - x.requests)[0];
            const topCi = ciw.filter(w => w.requests).sort((x, y) => y.requests - x.requests);
            const lost = [['declined', 'declined'], ['cancelled', 'cancelled by the guest'], ['expired', 'left unanswered until they expired'], ['no_show', 'no-show', 'no-shows']].filter(([k]) => by[k]).map(([k, l, many]) => `${nf(by[k])} ${many && by[k] !== 1 ? many : l}`);
            const lines = t.requests ? [
                `${plural(t.requests, 'room request')} ${t.requests === 1 ? 'was' : 'were'} made through ZTIMS from ${esc(rangeText())}, and ${nf(kept)} ${kept === 1 ? 'was' : 'were'} accepted.`,
                lost.length ? `Of the rest: ${listNames(lost)}.` : '',
                busiestReq && d.months.filter(m => m.requests).length > 1 ? `Most requests came in ${esc(periodLabel(busiestReq.key))} (${nf(busiestReq.requests)}).` : '',
                topCi.length ? `Guests most often asked to arrive on a ${DAY_NAME[topCi[0].weekday]} (${plural(topCi[0].requests, 'accepted request')}).` : '',
                d.leadTimeDays.median != null ? `Guests usually booked ${plural(Math.round(d.leadTimeDays.median), 'day')} before they arrived.` : '',
                d.answerTimeHours.median != null ? (d.answerTimeHours.median < 1 ? 'Requests were usually answered within an hour.' : `Requests were usually answered within ${dec(d.answerTimeHours.median)} hours.`) : '',
                d.byCountry.length ? `Most requests came from guests living in ${esc(name(d.byCountry[0].code))} (${nf(d.byCountry[0].requests)}).` : ''
            ] : [`No room request was made through ZTIMS from ${esc(rangeText())}.`];
            return tiles + `<div class="ax-grid">` + insights(lines) +
                card('Requests by the month they were made', columns(months, p => p.figures.n, { unit: 'requests', unitLabel: 'Requests', label: 'Room requests per month' }) + table(['Month', 'Requests'], d.months.map(m => [esc(periodLabel(m.key)), nf(m.requests)]), 'Requests by month'), { wide: true }) +
                card('What happened to them', hbars(STATUS.map(([k, l]) => ({ label: l, value: by[k] || 0 })), 'requests')) +
                card('Arrival day asked for', ciw.length ? hbars(ciw.map(w => ({ label: DAY_NAME[w.weekday], value: w.requests })), 'accepted requests') : empty('No accepted request yet.'), { foot: 'Accepted requests, by the weekday of check-in.' }) +
                card('Where the guests live', d.byCountry.length ? hbars(d.byCountry.slice(0, 10).map(c => ({ label: name(c.code), value: c.requests })), 'requests') : empty('No requests in this range.'), { foot: d.leadTimeDays.median == null ? '' : `Guests usually request ${plural(Math.round(d.leadTimeDays.median), 'day')} before check-in.` }) + `</div>`;
        }

        /* ---- reporting coverage (officer) ------------------------------------------ */
        async function viewCoverage() {
            const [gaps, acc, att] = await Promise.all([
                A().api('/analytics/coverage'),
                A().api(`/analytics/accommodation?${params({ compare: null, granularity: 'month' })}`),
                A().api(`/analytics/attractions?${params({ compare: null, granularity: 'month' })}`)
            ]);
            const cell = (p, extra) => { const c = p.coverage || {}; if (p.future) return 'Not yet'; if (!c.expected) return '–'; const more = extra.reduce((a, k) => a + (c[k] || 0), 0); return `${nf(c.finalized || 0)} of ${nf(c.expected)}${more ? ` (+${more} not finalized)` : ''}${c.missing ? ` · ${c.missing} missing` : ''}`; };
            const rows = acc.periods.map((p, i) => [esc(p.label), cell(p, ['submitted']), att.periods[i] ? cell(att.periods[i], ['submitted', 'draft']) : '–']);
            const open = acc.periods.filter(p => !p.future && !p.complete).length + att.periods.filter(p => !p.future && !p.complete && (p.coverage.expected || 0) > 0).length;
            return `<div class="stat-tiles ax-tiles">${gaps.gaps.map(g => tile(esc(g.label), nf(g.count), '', g.count ? 'ax-tile--partial' : '')).join('')}${tile('Incomplete months in this range', nf(open), '')}</div><div class="ax-grid">` +
                card('Reports finalized each month', `<div class="ax-scroll"><table class="ztims-table"><caption class="sr-only">Reports finalized each month</caption><thead><tr><th scope="col">Month</th><th scope="col">Places to stay</th><th scope="col">Attractions</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>`,
                    { wide: true, foot: 'To follow up a missing report, open Tourist Influx Report → Tracker.' }) + `</div>`;
        }

        const VIEWS = { accommodation: viewAccommodation, attractions: viewAttractions, requests: viewRequests, coverage: viewCoverage, guests: viewGuests };
        selectTab(tab);
        return { refresh: draw };
    }

    window.ztimsAnalytics = { mount };
})();
