import { useEffect, useMemo, useRef, useState } from 'react';
import { AlignCenter, BookOpen, ChevronLeft, ChevronRight, Download, FileDown, Grid3X3, ImageDown, LoaderCircle, Moon, Plus, Printer, RotateCcw, Save, Settings2, Sparkles, Sun, Type, Upload } from 'lucide-react';
import { toPng } from 'html-to-image';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

type GridType = '田字格' | '米字格' | '九宫格' | '方格' | '横线' | '空白';
type Mode = '描红' | '对照' | '临摹' | '空白';
type Paper = '宣纸' | '素白' | '护眼绿' | '仿古';
type Orientation = 'portrait' | 'landscape';
type Layout = 'default' | 'center';
type FontItem = { name: string; family: string; category: string; css?: string; local?: boolean };
const FONTS: FontItem[] = [
    { name: '马善政毛笔楷书', family: 'Ma Shan Zheng', category: '楷书', local: true },
    { name: '钟齐志莽行书', family: 'Zhi Mang Xing', category: '行书', local: true },
    { name: '刘建毛草', family: 'Liu Jian Mao Cao', category: '草书', local: true },
    { name: '龙藏体', family: 'Long Cang', category: '行书', local: true },
    { name: '站酷小薇体', family: 'ZCOOL XiaoWei', category: '碑刻', local: true },
];
const CLASSICS: { [k: string]: string } = {
    '心经': '观自在菩萨，行深般若波罗蜜多时，照见五蕴皆空，度一切苦厄。舍利子，色不异空，空不异色；色即是空，空即是色。受想行识，亦复如是。',
    '静夜思': '床前明月光，疑是地上霜。\n举头望明月，低头思故乡。',
    '兰亭序': '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭，修禊事也。群贤毕至，少长咸集。此地有崇山峻岭，茂林修竹。',
    '千字文': '天地玄黄，宇宙洪荒。日月盈昃，辰宿列张。寒来暑往，秋收冬藏。闰余成岁，律吕调阳。云腾致雨，露结为霜。'
};
const MM = 3.7795275591;
const TC_FALLBACK: Record<string, string> = {
    'Ma Shan Zheng': '"Kaiti TC", "BiauKai", "DFKai-SB"',
    'Zhi Mang Xing': '"Xingkai TC", "STXingkai", "Kaiti TC"',
    'Liu Jian Mao Cao': '"HanziPen TC", "Hannotate TC", "Kaiti TC"',
    'Long Cang': '"Hannotate TC", "HanziPen TC", "Kaiti TC"',
    'ZCOOL XiaoWei': '"Weibei TC", "STKaiti", "Kaiti TC"'
};

function GridCell({ char, grid, mode, opacity, font }: { char: string; grid: GridType; mode: Mode; opacity: number; font: string }) {
    const show = !!char && mode !== '空白';
    return <div className={`cell grid-${grid}`}><i /><b /><span style={{ fontFamily: `"${font}", ${TC_FALLBACK[font] || '"Kaiti TC", "KaiTi"'}, serif`, opacity: show ? opacity : 0 }}>{char}</span></div>
}

function layoutPages(stream: string[], opts: { columns: number; rows: number; perPage: number; mode: Mode; orientation: Orientation; layout: Layout }): { content: string[] }[] {
    const { columns, rows, perPage, mode, orientation, layout } = opts;
    const portrait = orientation === 'portrait';
    const W = portrait ? columns : rows;
    const linesPerPage = portrait ? rows : columns;
    const inlineContrast = mode === '对照' && layout === 'default';
    const lineContrast = mode === '对照' && layout === 'center';
    const step = inlineContrast ? 2 : 1;
    // 阶段1：按书写线分行，保留换行符与空格
    const lines: string[][] = [];
    let cur: string[] = [], used = 0;
    const pushLine = () => { lines.push(cur); cur = []; used = 0 };
    for (const ch of stream) {
        if (ch === '\n') { pushLine(); continue }
        if (used + step > W) pushLine();
        cur.push(ch); used += step;
    }
    if (cur.length || lines.length === 0) pushLine();
    // 阶段2：分页 + 居中 + 对照行展开
    const pages: { content: string[] }[] = [];
    let grid: string[][] = [];
    let usedLines = 0;
    const flushPage = () => {
        const content: string[] = [];
        for (let l = 0; l < linesPerPage; l++) for (let c = 0; c < W; c++) content.push(grid[l]?.[c] ?? '');
        pages.push({ content }); grid = []; usedLines = 0;
    };
    for (const line of lines) {
        const needLines = lineContrast ? 2 : 1;
        if (usedLines + needLines > linesPerPage && usedLines > 0) flushPage();
        const occ = line.length * step;
        const lead = layout === 'center' ? Math.max(0, Math.floor((W - occ) / 2)) : 0;
        const cells: string[] = Array.from({ length: W }, () => '');
        let p = lead;
        for (const ch of line) {
            cells[p] = ch === ' ' ? '' : ch; p++;
            if (inlineContrast) { cells[p] = ''; p++ }
        }
        grid.push(cells); usedLines++;
        if (lineContrast) { grid.push(Array.from({ length: W }, () => '')); usedLines++ }
    }
    flushPage();
    return pages;
}

function useLocalStorage<T>(key: string, initial: T) {
    const [value, setValue] = useState<T>(() => { try { const s = localStorage.getItem(key); return s !== null ? JSON.parse(s) as T : initial; } catch { return initial; } });
    useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { } }, [key, value]);
    return [value, setValue] as const;
}

export function App() {
    const [text, setText] = useLocalStorage('cs.text', CLASSICS['静夜思']); const [grid, setGrid] = useLocalStorage<GridType>('cs.grid', '米字格');
    const [mode, setMode] = useLocalStorage<Mode>('cs.mode', '描红'); const [paper, setPaper] = useLocalStorage<Paper>('cs.paper', '宣纸');
    const [font, setFont] = useState(() => { try { const f = localStorage.getItem('cs.fontFamily'); if (f) { const found = FONTS.find(item => item.family === f); if (found) return found; } } catch { } return FONTS[0]; }); const [fonts, setFonts] = useState(FONTS); const [fontStatus, setFontStatus] = useState('');
    const [renderFont, setRenderFont] = useState(FONTS[0].family);
    const [orientation, setOrientation] = useLocalStorage<Orientation>('cs.orientation', 'portrait');
    const [layout, setLayout] = useLocalStorage<Layout>('cs.layout', 'default');
    const [size, setSize] = useLocalStorage('cs.size', 20); const [gap, setGap] = useLocalStorage('cs.gap', 2); const [opacity, setOpacity] = useLocalStorage('cs.opacity', .38); const [fontScale, setFontScale] = useLocalStorage('cs.fontScale', 100);
    const [page, setPage] = useState(0); const [dark, setDark] = useState(false); const [exporting, setExporting] = useState(false);
    const pageRef = useRef<HTMLDivElement>(null); const fileRef = useRef<HTMLInputElement>(null); const templateRef = useRef<HTMLInputElement>(null);
    const stream = useMemo(() => text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split(''), [text]); const charCount = useMemo(() => stream.filter(c => c !== '\n' && c !== ' ').length, [stream]); const W_mm = orientation === 'portrait' ? 181 : 267; const H_mm = orientation === 'portrait' ? 249 : 170; const columns = Math.max(1, Math.floor((W_mm + gap) / (size + gap))); const rows = Math.max(1, Math.floor((H_mm + gap) / (size + gap))); const perPage = columns * rows;
    const pages = useMemo(() => { const base = layoutPages(stream, { columns, rows, perPage, mode, orientation, layout }); return mode === '临摹' ? base.flatMap(p => [{ ...p, blank: false }, { ...p, blank: true }]) : base.map(p => ({ ...p, blank: mode === '空白' })) }, [stream, columns, rows, perPage, mode, orientation, layout]);
    useEffect(() => setPage(p => Math.min(p, pages.length - 1)), [pages.length]);
    useEffect(() => { try { localStorage.setItem('cs.fontFamily', font.family); } catch { } }, [font]);
    useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark]);
    useEffect(() => { if (!font.local || font.family.startsWith('Custom-')) return; let active = true; const glyphs = [...new Set(['永', '和', '九', '年', ...stream.filter(c => c !== '\n' && c !== ' ')])].slice(0, 1200).join(''); setFontStatus('正在从本地加载字体…'); document.fonts.load(`32px "${font.family}"`, glyphs).then(() => { if (active) { setRenderFont(font.family); setFontStatus('本地字体已完整加载') } }).catch(() => active && setFontStatus('字体加载失败')); return () => { active = false } }, [font, stream]);
    const uploadFont = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (!f) return; const url = URL.createObjectURL(f), family = `Custom-${Date.now()}`; try { const face = await new FontFace(family, `url(${url})`).load(); document.fonts.add(face); const item = { name: f.name.replace(/\.[^.]+$/, ''), family, category: '我的字体', local: true }; setFonts(v => [item, ...v]); setFont(item); setRenderFont(family); setFontStatus('本地字体已加载') } catch { setFontStatus('无法读取该字体文件') } };
    const exportPNG = async () => { if (!pageRef.current) return; setExporting(true); try { const data = await toPng(pageRef.current, { pixelRatio: 3, backgroundColor: '#fff' }); const a = document.createElement('a'); a.href = data; a.download = `字帖-${page + 1}.png`; a.click() } finally { setExporting(false) } };
    const exportPDF = async () => { if (exporting) return; const timeout = <T,>(promise: Promise<T>, ms: number, label: string) => Promise.race<T>([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}超时`)), ms))]); setExporting(true); try { const glyphs = [...new Set(stream.filter(c => c !== '\n' && c !== ' '))].join(''); await timeout(document.fonts.load(`52px "${font.family}"`, glyphs), 15000, '当前字体加载'); await timeout(document.fonts.ready, 15000, '字体准备'); const nodes = [...document.querySelectorAll<HTMLElement>('.sheet')]; if (!nodes.length) throw new Error('没有可导出的页面'); const landscape = orientation === 'landscape', w = landscape ? 297 : 210, h = landscape ? 210 : 297; const paperColors: Record<Paper, string> = { '宣纸': '#f8f1df', '素白': '#ffffff', '护眼绿': '#edf4e7', '仿古': '#ead8b5' }; const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation, compress: true }); for (let i = 0; i < nodes.length; i++) { const node = nodes[i]; const oldBackground = node.style.background, oldBackgroundImage = node.style.backgroundImage; node.classList.add('export-target'); node.style.backgroundColor = paperColors[paper]; if (paper === '素白') { node.style.background = '#ffffff'; node.style.backgroundImage = 'none' } await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))); try { const canvas = await timeout(html2canvas(node, { scale: 1.7, backgroundColor: paperColors[paper], useCORS: true, logging: false, imageTimeout: 10000, onclone: doc => { doc.querySelectorAll<HTMLElement>('.sheet').forEach(sheet => { if (paper === '素白') { sheet.style.background = '#ffffff'; sheet.style.backgroundImage = 'none' } }) } }), 30000, `第 ${i + 1} 页生成`); const data = canvas.toDataURL('image/jpeg', .94); if (i) pdf.addPage('a4', orientation); pdf.addImage(data, 'JPEG', 0, 0, w, h, undefined, 'FAST') } finally { node.style.background = oldBackground; node.style.backgroundImage = oldBackgroundImage; node.classList.remove('export-target') } } pdf.save('CalliSheet-字帖.pdf') } catch (error) { console.error('PDF export failed', error); alert(error instanceof Error ? `PDF 导出失败：${error.message}` : 'PDF 导出失败，请刷新页面后重试') } finally { document.querySelectorAll('.export-target').forEach(node => node.classList.remove('export-target')); setExporting(false) } };
    const saveTemplate = () => { const blob = new Blob([JSON.stringify({ grid, mode, paper, orientation, layout, font: font.name, size, gap, opacity, fontScale }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '字帖模板.json'; a.click() };
    const importTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { const data = JSON.parse(await file.text()) as Partial<{ grid: GridType; mode: Mode; paper: Paper; orientation: Orientation; layout: Layout; font: string; size: number; gap: number; opacity: number; fontScale: number }>; const grids: GridType[] = ['田字格', '米字格', '九宫格', '方格', '横线', '空白'], modes: Mode[] = ['描红', '对照', '临摹', '空白'], papers: Paper[] = ['宣纸', '素白', '护眼绿', '仿古']; if (data.grid && grids.includes(data.grid)) setGrid(data.grid); if (data.mode && modes.includes(data.mode)) setMode(data.mode); if (data.paper && papers.includes(data.paper)) setPaper(data.paper); if (data.orientation && ['portrait', 'landscape'].includes(data.orientation)) setOrientation(data.orientation); if (data.layout && ['default', 'center'].includes(data.layout)) setLayout(data.layout); if (typeof data.size === 'number') setSize(Math.min(30, Math.max(10, data.size))); if (typeof data.gap === 'number') setGap(Math.min(8, Math.max(0, data.gap))); if (typeof data.opacity === 'number') setOpacity(Math.min(.7, Math.max(.15, data.opacity))); if (typeof data.fontScale === 'number') setFontScale(Math.min(125, Math.max(85, data.fontScale))); if (data.font) { const matched = fonts.find(item => item.name === data.font || item.family === data.font); if (matched) setFont(matched) } setFontStatus('模板已成功导入') } catch { alert('模板导入失败：请选择由 CalliSheet 导出的 JSON 文件') } };
    return <div className="app" style={{ '--calligraphy-font': `"${renderFont}"` } as React.CSSProperties}>
        <header><div className="brand"><div className="seal">字</div><div><strong>CalliSheet</strong><small>字帖工坊</small></div></div><nav><span className="online"><i />所有内容仅在本机处理</span><button className="iconBtn" onClick={() => setDark(v => !v)}>{dark ? <Sun /> : <Moon />}</button><input ref={templateRef} hidden type="file" accept="application/json,.json" onChange={importTemplate} /><button className="ghost" onClick={() => templateRef.current?.click()}><Upload />导入模板</button><button className="ghost" onClick={saveTemplate}><Save />保存模板</button><button className="primary" onClick={exportPDF}><Download />导出作品</button></nav></header>
        <main><aside>
            <section><h3><span>01</span>书写内容</h3><div className="textarea"><textarea value={text} onChange={e => setText(e.target.value)} placeholder="在这里输入想练习的文字…" /><small>{charCount} 字 · 约 {pages.length} 页</small></div><div className="quick">{Object.keys(CLASSICS).map(k => <button onClick={() => setText(CLASSICS[k])} key={k}>{k}</button>)}</div></section>
            <section><h3><span>02</span>书法字体</h3><label className="field"><small>选择字体</small><select value={font.family} onChange={e => setFont(fonts.find(f => f.family === e.target.value)!)}>{fonts.map(f => <option value={f.family} key={f.family}>{f.name} · {f.category}</option>)}</select></label><div className="fontPreview" style={{ fontFamily: font.family }}>永 和 九 年</div><div className="fontStatus">{fontStatus && <><i className={fontStatus.includes('正在') ? 'loading' : ''} />{fontStatus}</>}</div><input ref={fileRef} hidden type="file" accept=".ttf,.otf,.woff,.woff2" onChange={uploadFont} /><button className="upload" onClick={() => fileRef.current?.click()}><Upload />上传本地字体 <small>TTF / OTF / WOFF2</small></button></section>
            <section><h3><span>03</span>字帖样式</h3><div className="label">格子类型</div><div className="gridOptions">{(['田字格', '米字格', '九宫格', '方格', '横线', '空白'] as GridType[]).map(g => <button className={grid === g ? 'active' : ''} onClick={() => setGrid(g)} key={g}><Grid3X3 />{g}</button>)}</div><div className="label">练习模式</div><div className="segmented">{(['描红', '对照', '临摹', '空白'] as Mode[]).map(m => <button className={mode === m ? 'active' : ''} onClick={() => setMode(m)} key={m}>{m}</button>)}</div></section>
            <section><h3><span>04</span>页面与细节</h3><div className="two"><label className="field"><small>纸张</small><select value={paper} onChange={e => setPaper(e.target.value as Paper)}><option>宣纸</option><option>素白</option><option>护眼绿</option><option>仿古</option></select></label><label className="field"><small>纸张规格</small><select><option>A4</option></select></label></div><div className="label orientationLabel">页面方向</div><div className="orientationSwitch"><button className={orientation === 'portrait' ? 'active' : ''} onClick={() => setOrientation('portrait')}><span className="paperIcon portraitIcon" />纵向</button><button className={orientation === 'landscape' ? 'active' : ''} onClick={() => setOrientation('landscape')}><span className="paperIcon landscapeIcon" />横向</button></div><div className="label orientationLabel">页面布局</div><div className="orientationSwitch"><button className={layout === 'default' ? 'active' : ''} onClick={() => setLayout('default')}><Grid3X3 />默认布局</button><button className={layout === 'center' ? 'active' : ''} onClick={() => setLayout('center')}><AlignCenter />分行居中</button></div><Range label="格子大小" value={size} min={10} max={30} unit="mm" onChange={setSize} /><Range label="格子间距" value={gap} min={0} max={8} unit="mm" onChange={setGap} /><Range label="描红浓度" value={Math.round(opacity * 100)} min={15} max={70} unit="%" onChange={v => setOpacity(v / 100)} /><Range label="字号比例" value={fontScale} min={85} max={125} unit="%" onChange={setFontScale} /><button className="reset" onClick={() => { setSize(20); setGap(2); setOpacity(.38); setFontScale(100) }}><RotateCcw />恢复默认设置</button></section>
        </aside>
            <div className="workspace"><div className="toolbar"><div><button className="tool active"><BookOpen />实时预览</button><span>A4 · {orientation === 'portrait' ? '纵向横排' : '横向竖排 · 右起'} · {pages.length} 页</span></div><div><button className="tool" onClick={() => window.print()}><Printer />打印</button><button className="tool" onClick={exportPNG}><ImageDown />PNG</button><button className="tool" onClick={exportPDF}><FileDown />PDF</button></div></div>
                <div className="canvasWrap">{pages.map((p, pi) => { const printable = orientation === 'portrait' ? 181 : 267; const fitted = Math.min(size, (printable - gap * (columns - 1)) / columns); return <div key={pi} className={`sheet ${orientation} paper-${paper} ${pi === page ? 'visible' : ''}`} ref={pi === page ? pageRef : undefined}><div className="sheetHead"><div><b>习字 · {font.category}</b><span>{font.name}{mode === '临摹' && (p.blank ? ' · 练习页' : ' · 范字页')}</span></div><em>CalliSheet 字帖工坊</em></div><div className="cells" style={{ gap: `${gap * MM}px`, gridTemplateColumns: `repeat(${columns},${fitted * MM}px)`, gridTemplateRows: `repeat(${rows},${fitted * MM}px)`, ['--cell' as any]: `${fitted * MM}px`, ['--font-ratio' as any]: `${0.68 * fontScale / 100}` } as React.CSSProperties}>{Array.from({ length: perPage }, (_, i) => { const row = Math.floor(i / columns), col = i % columns; const textIndex = orientation === 'landscape' ? (columns - 1 - col) * rows + row : i; const cellChar = p.content[textIndex] || ''; const cellMode: Mode = p.blank ? '空白' : mode; return <GridCell key={i} char={cellChar} grid={grid} mode={cellMode} opacity={opacity} font={font.family} /> })}</div><footer><span>{orientation === 'landscape' ? '右起竖书 · 自上而下' : '临池学书 · 静心见性'}</span><b>{pi + 1} / {pages.length}</b></footer></div> })}</div>
                <div className="pager"><button disabled={page === 0} onClick={() => setPage(v => v - 1)}><ChevronLeft /></button><span>第 <b>{page + 1}</b> 页，共 {pages.length} 页</span><button disabled={page === pages.length - 1} onClick={() => setPage(v => v + 1)}><ChevronRight /></button></div>
            </div></main>{exporting && <div className="exportMask"><LoaderCircle /><b>正在生成高清文件…</b><span>排版与文字始终留在你的设备上</span></div>}
    </div>
}
function Range({ label, value, min, max, unit, onChange }: { label: string, value: number, min: number, max: number, unit: string, onChange: (v: number) => void }) { return <label className="range"><span>{label}<b>{value}{unit}</b></span><input type="range" min={min} max={max} value={value} onChange={e => onChange(+e.target.value)} /></label> }
