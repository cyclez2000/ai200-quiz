import fitz
import hashlib
import json
import os
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

PDF_PATH = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PDF_PATH", "AI-200.pdf")
ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "public" / "images" / "q"
DATA_OUT = ROOT / "public" / "data" / "quiz-data.json"

DOMAINS = [
    {
        "id": "containerized",
        "order": 1,
        "titleEn": "Develop containerized solutions on Azure",
        "titleZh": "在 Azure 上开发容器化解决方案",
        "shortEn": "Containerized Solutions",
        "shortZh": "容器化解决方案",
    },
    {
        "id": "data-management",
        "order": 2,
        "titleEn": "Develop AI solutions by using Azure data management services",
        "titleZh": "使用 Azure 数据管理服务开发 AI 解决方案",
        "shortEn": "AI Data Management",
        "shortZh": "AI 数据管理服务",
    },
    {
        "id": "connect-consume",
        "order": 3,
        "titleEn": "Connect to and consume Azure services",
        "titleZh": "连接并使用 Azure 服务",
        "shortEn": "Connect & Consume Services",
        "shortZh": "连接与使用服务",
    },
    {
        "id": "secure-monitor",
        "order": 4,
        "titleEn": "Secure, monitor, troubleshoot Azure solutions",
        "titleZh": "保护、监控、排查 Azure 解决方案",
        "shortEn": "Secure, Monitor & Troubleshoot",
        "shortZh": "安全、监控与排错",
    },
]

DOMAIN_EN_TO_ID = {d["titleEn"].lower(): d["id"] for d in DOMAINS}
DOMAIN_ZH_PREFIXES = [
    "在 Azure 上开发容器化解决方案",
    "使用 Azure 数据管理服务开发 AI 解决方案",
    "使用Azure数据管理服务开发AI解决方案",
    "连接并使用 Azure 服务",
    "连接和使用 Azure 服务",
    "安全、监控、故障排除 Azure 解决方案",
    "保护、监控、排查 Azure 解决方案",
    "保护、监控和排查 Azure 解决方案",
]


def save_image(img_bytes: bytes, ext: str) -> str:
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    h = hashlib.md5(img_bytes).hexdigest()[:12]
    ext_clean = "jpg" if ext.lower() == "jpeg" else ext.lower()
    fname = f"{h}.{ext_clean}"
    fpath = IMG_DIR / fname
    if not fpath.exists():
        fpath.write_bytes(img_bytes)
    return f"/images/q/{fname}"


def extract_column_items(doc: fitz.Document, is_right: bool):
    """Extract ordered stream of paragraphs/lines and images for left (EN) or right (ZH) half."""
    mid = 595.0
    items = []
    for pno, page in enumerate(doc):
        blocks = page.get_text("dict")["blocks"]
        # Collect bullet icon y-positions (9x6 images) to tag corresponding text lines
        bullet_ys = []
        col_blocks = []
        for b in blocks:
            x0, y0, x1, y1 = b["bbox"]
            # Skip spanning header watermark
            if y0 < 40 and x0 < 590 and x1 > 600:
                continue
            in_col = (x0 >= mid) if is_right else (x0 < mid)
            if not in_col:
                continue
            if b["type"] == 1:
                w, h = b.get("width", 0), b.get("height", 0)
                if w <= 20 and h <= 20:
                    bullet_ys.append((y0 + y1) / 2.0)
                    continue
                col_blocks.append((y0, x0, "img", b))
            elif b["type"] == 0:
                col_blocks.append((y0, x0, "text", b))

        col_blocks.sort(key=lambda t: (round(t[0], 1), round(t[1], 1)))
        used_bullets = set()

        for y0, x0, kind, b in col_blocks:
            if kind == "img":
                url = save_image(b["image"], b["ext"])
                items.append({
                    "kind": "img",
                    "page": pno + 1,
                    "x0": round(x0, 1),
                    "y0": round(y0, 1),
                    "url": url,
                    "w": b["width"],
                    "h": b["height"],
                })
            else:
                # Emit each line inside block while tracking block boundaries & bullets
                block_lines = []
                for li, line in enumerate(b["lines"]):
                    txt = "".join(s["text"] for s in line["spans"]).strip()
                    if not txt or "学习小店" in txt:
                        continue
                    ly0 = line["bbox"][1]
                    ly1 = line["bbox"][3]
                    ly_mid = (ly0 + ly1) / 2.0
                    lx0 = line["bbox"][0]
                    non_empty_spans = [s for s in line["spans"] if s["text"].strip()]
                    is_bold = any(
                        "Bold" in s["font"] or (s["flags"] & 16)
                        for s in non_empty_spans
                    )
                    starts_bold_label = bool(
                        non_empty_spans
                        and ("Bold" in non_empty_spans[0]["font"] or (non_empty_spans[0]["flags"] & 16))
                        and re.match(r"^[A-Za-z0-9\u4e00-\u9fff /&\(\)_-]{2,36}[：:]", txt)
                    )
                    is_bullet = False
                    for bi, by in enumerate(bullet_ys):
                        if bi not in used_bullets and abs(ly_mid - by) < 6.0:
                            is_bullet = True
                            used_bullets.add(bi)
                            break
                    if is_bullet and not txt.startswith(("●", "•", "-")):
                        txt = "• " + txt
                    elif txt.startswith("●"):
                        txt = "• " + txt[1:].strip()
                    block_lines.append({
                        "kind": "line",
                        "page": pno + 1,
                        "x0": round(lx0, 1),
                        "y0": round(ly0, 1),
                        "bold": is_bold,
                        "starts_bold_label": starts_bold_label,
                        "new_block": li == 0,
                        "text": txt,
                    })
                items.extend(block_lines)
    return items


def merge_wrapped_lines(line_objs, is_zh=False):
    """Merge PDF hard-wrapped lines back into clean paragraphs while preserving bullets, code, URLs, headings."""
    if not line_objs:
        return []
    paras = []
    cur = ""
    cur_is_url = False

    def flush():
        nonlocal cur, cur_is_url
        if cur.strip():
            paras.append(cur.strip())
        cur = ""
        cur_is_url = False

    for obj in line_objs:
        t = obj["text"].strip()
        if not t:
            continue
        # Fix spurious trailing 'n' artifacts in machine-translated Chinese PDF where \n leaked
        if is_zh:
            t = re.sub(r"([。；：\)）\u4e00-\u9fff])n$", r"\1", t)
            t = re.sub(r"\bn\|", " |", t)

        is_bullet = t.startswith(("• ", "- ", "* "))
        is_box = bool(re.match(r"^(Box\s*\d+|框\s*\d+|Step\s*\d+|步骤\s*\d+|Note:|注意[：:]|Correct:|Incorrect:|正确[：:]|不正确[：:]|Example|示例)", t, re.I))
        is_code = bool(re.match(r"^(az\s|kubectl\s|docker\s|python\s|pip\s|curl\s|--|\||from\s|import\s|def\s|class\s|async\s|await\s|const\s|let\s|var\s|public\s|SELECT\s|CREATE\s|INSERT\s|UPDATE\s|\{|\}|\[|\]|\"[a-zA-Z0-9_]+\":|apiVersion:|kind:|metadata:|spec:|containers:|image:|env:|name:|value:|resources:|requests:|limits:|subscriptionClient|resourceGroupName|namespaceName|connectionString)", t))
        is_url_start = t.startswith(("http://", "https://"))

        if is_url_start:
            flush()
            cur = t
            cur_is_url = True
            continue

        # Continuation of a wrapped URL
        if cur_is_url:
            if (
                not is_bullet
                and not is_box
                and " " not in t
                and re.match(r"^[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+$", t)
            ):
                cur += t
                continue
            else:
                flush()

        if is_code or is_bullet or is_box or obj.get("starts_bold_label") or obj.get("new_block"):
            # Wait: check if previous line ended mid-sentence across a page break!
            if (
                cur
                and obj.get("new_block")
                and not is_bullet
                and not is_box
                and not is_code
                and not obj.get("starts_bold_label")
                and not cur.endswith((".", "?", "!", ":", "。", "？", "！", "：", ";", "；"))
                and not obj.get("bold")
                and len(cur) > 35
            ):
                # Likely a page-break continuation of the same paragraph
                joiner = "" if (is_zh and re.search(r"[\u4e00-\u9fff]$", cur) and re.match(r"^[\u4e00-\u9fff]", t)) else " "
                if cur.endswith("-") and not is_zh:
                    cur = cur[:-1] + t
                else:
                    cur = cur + joiner + t
                continue
            flush()
            cur = t
        else:
            if not cur:
                cur = t
            else:
                if cur.endswith("-") and not is_zh and re.match(r"^[a-z]", t):
                    cur = cur[:-1] + t
                elif is_zh and re.search(r"[\u4e00-\u9fff，。、；：（）]$", cur) and re.match(r"^[\u4e00-\u9fff（]", t):
                    cur = cur + t
                else:
                    cur = cur + " " + t
    flush()
    return paras


def extract_case_studies(en_items, zh_items):
    """Extract the two unique Case Studies (Fabrikam Inc. and Proseware Inc.) with structured sections."""
    # Fabrikam is on pages 2-3 (Testlet 1 before QUESTION 1)
    # Proseware is on pages 42-43 (Testlet 2 before QUESTION 1)
    def slice_testlet(items, start_page, end_page, is_zh):
        out = []
        started = False
        q_pat = r"^问题\s*1$" if is_zh else r"^QUESTION\s+1$"
        bg_pat = r"^背景$" if is_zh else r"^Background$"
        for it in items:
            if it["page"] < start_page or it["page"] > end_page:
                continue
            if it["kind"] != "line":
                continue
            t = it["text"]
            if not started:
                if re.match(bg_pat, t):
                    started = True
                    out.append(it)
                continue
            if re.match(q_pat, t):
                break
            out.append(it)
        return out

    def split_sections(lines, heading_map, is_zh):
        sections = []
        cur_id = None
        cur_title = None
        cur_lines = []
        for obj in lines:
            t = obj["text"].strip()
            matched_id = None
            for hid, pat in heading_map:
                if re.match(pat, t, re.I):
                    matched_id = hid
                    break
            if matched_id:
                if cur_id is not None:
                    sections.append((cur_id, cur_title, merge_wrapped_lines(cur_lines, is_zh=is_zh)))
                cur_id = matched_id
                cur_title = t
                cur_lines = []
            else:
                cur_lines.append(obj)
        if cur_id is not None:
            sections.append((cur_id, cur_title, merge_wrapped_lines(cur_lines, is_zh=is_zh)))
        return sections

    fab_map_en = [
        ("background", r"^Background$"),
        ("environment", r"^Current environment$"),
        ("business", r"^Business requirements$"),
        ("technical", r"^Technical requirements$"),
    ]
    fab_map_zh = [
        ("background", r"^背景$"),
        ("environment", r"^当前环境$"),
        ("business", r"^业务需求$"),
        ("technical", r"^技术要求$"),
    ]
    pro_map_en = [
        ("background", r"^Background$"),
        ("architecture", r"^Planned application architecture$"),
        ("monitoring", r"^Monitoring$"),
        ("business", r"^Business Requirements$"),
        ("technical", r"^Technical Requirements$"),
        ("issues", r"^Known Issues$"),
    ]
    pro_map_zh = [
        ("background", r"^背景$"),
        ("architecture", r"^计划的应用架构$"),
        ("monitoring", r"^监控$"),
        ("business", r"^业务需求$"),
        ("technical", r"^技术要求$"),
        ("issues", r"^已知问题$"),
    ]

    fab_en = split_sections(slice_testlet(en_items, 2, 3, False), fab_map_en, False)
    fab_zh = split_sections(slice_testlet(zh_items, 2, 3, True), fab_map_zh, True)
    pro_en = split_sections(slice_testlet(en_items, 42, 43, False), pro_map_en, False)
    pro_zh = split_sections(slice_testlet(zh_items, 42, 43, True), pro_map_zh, True)

    def split_labeled_items(paras, labels):
        joined = " ".join(paras)
        pat = r"(?=(?:" + "|".join(re.escape(l) for l in labels) + r"))"
        parts = [p.strip() for p in re.split(pat, joined) if p.strip()]
        return ["• " + p if not p.startswith("• ") else p for p in parts]

    fab_biz_en = ["Customer experience:", "Operational cost efficiency:", "Data integrity and freshness:", "Security and compliance:", "Global scalability:"]
    fab_biz_zh = ["客户体验：", "运营成本效率：", "数据完整性和时效性：", "安全性和合规性：", "全球可扩展性："]
    fab_tech_en = ["Performance:", "Database optimization:", "Database performance:", "Data load strategy:", "Caching:", "Identity:", "Secret management:", "Scaling:", "CI/CD:", "Monitoring:"]
    fab_tech_zh = ["性能：", "数据库优化：", "数据库性能：", "数据加载策略：", "缓存：", "身份：", "秘密管理：", "扩展：", "CI/CD：", "监控："]

    fab_en = [
        (sid, t, split_labeled_items(ps, fab_biz_en) if sid == "business" else (split_labeled_items(ps, fab_tech_en) if sid == "technical" else ps))
        for sid, t, ps in fab_en
    ]
    fab_zh = [
        (sid, t, split_labeled_items(ps, fab_biz_zh) if sid == "business" else (split_labeled_items(ps, fab_tech_zh) if sid == "technical" else ps))
        for sid, t, ps in fab_zh
    ]

    def combine(cid, name_en, name_zh, sub_en, sub_zh, sec_en, sec_zh):
        zh_by_id = {sid: (title, paras) for sid, title, paras in sec_zh}
        sections = []
        for sid, title_en, paras_en in sec_en:
            title_zh, paras_zh = zh_by_id.get(sid, (title_en, []))
            sections.append({
                "id": sid,
                "titleEn": title_en,
                "titleZh": title_zh,
                "paragraphsEn": paras_en,
                "paragraphsZh": paras_zh,
            })
        return {
            "id": cid,
            "nameEn": name_en,
            "nameZh": name_zh,
            "subtitleEn": sub_en,
            "subtitleZh": sub_zh,
            "sections": sections,
        }

    return [
        combine(
            "fabrikam",
            "Fabrikam Inc.",
            "Fabrikam 公司",
            "Global Retail Analytics · Demand Forecasting & Semantic Product Recommendations",
            "全球零售分析公司 · 需求预测与语义产品推荐平台",
            fab_en,
            fab_zh,
        ),
        combine(
            "proseware",
            "Proseware Inc.",
            "Proseware 公司",
            "Enterprise AI Knowledge Management · Cosmos DB Vector Search & Partner Webhooks",
            "企业级 AI 知识管理 · Cosmos DB 向量检索与合作伙伴 Webhook 平台",
            pro_en,
            pro_zh,
        ),
    ]


def is_boundary_line_en(t: str) -> bool:
    if t.lower() in DOMAIN_EN_TO_ID:
        return True
    if re.match(r"^(Testlet\s+\d+|Question Set\s+\d+)$", t):
        return True
    return False


def is_boundary_line_zh(t: str) -> bool:
    for p in DOMAIN_ZH_PREFIXES:
        if t.startswith(p):
            return True
    if re.match(r"^(试题组\s*\d+|问题集\s*\d+|题集\s*\d+|测试集\s*\d+|Testlet\s+\d+|Question Set\s+\d+)$", t):
        return True
    return False


def parse_en_question_chunk(chunk):
    """Parse one English question chunk (from QUESTION N up to next boundary/QUESTION)."""
    # Trim trailing domain / Testlet / Question Set lines belonging to the NEXT section
    trimmed = []
    for it in chunk:
        if it["kind"] == "line" and is_boundary_line_en(it["text"]):
            break
        trimmed.append(it)

    header = trimmed[0]["text"]
    source_num = int(re.search(r"\d+", header).group())
    page = trimmed[0]["page"]
    rest = trimmed[1:]

    # Detect type
    qtype = "mcq"
    if rest and rest[0]["kind"] == "line" and rest[0]["text"] == "HOTSPOT":
        qtype = "hotspot"
        rest = rest[1:]
    elif rest and rest[0]["kind"] == "line" and rest[0]["text"] == "DRAG DROP":
        qtype = "dragdrop"
        rest = rest[1:]

    # Locate key markers: Hot Area: / Select and Place:, Correct Answer:, Explanation/Reference:
    idx_prompt_marker = None
    idx_correct = None
    idx_expl = None
    for i, it in enumerate(rest):
        if it["kind"] != "line":
            continue
        t = it["text"]
        if idx_prompt_marker is None and t in ("Hot Area:", "Select and Place:"):
            idx_prompt_marker = i
        if idx_correct is None and t.startswith("Correct Answer:"):
            idx_correct = i
        if idx_expl is None and re.match(r"^Explanation/Reference:", t):
            idx_expl = i

    assert idx_correct is not None, f"Missing Correct Answer in Q p.{page}"

    # Extract Correct Answer text
    ca_line = rest[idx_correct]["text"]
    ca_str = ca_line.replace("Correct Answer:", "").strip()
    correct_letters = list(re.sub(r"[^A-H]", "", ca_str.upper()))

    # Split body before Correct Answer
    before_ca = rest[:idx_correct]
    # Split between Correct Answer and Explanation
    between_ca_expl = rest[idx_correct + 1 : idx_expl] if idx_expl is not None else rest[idx_correct + 1 :]
    after_expl = rest[idx_expl + 1 :] if idx_expl is not None else []

    stem_lines = []
    stem_images = []
    options = []
    prompt_images = []
    answer_images = []
    explanation_images = []

    if qtype in ("hotspot", "dragdrop"):
        if idx_prompt_marker is not None:
            pre_prompt = before_ca[:idx_prompt_marker]
            in_prompt = before_ca[idx_prompt_marker + 1 :]
        else:
            pre_prompt = before_ca
            in_prompt = []

        for it in pre_prompt:
            if it["kind"] == "line":
                stem_lines.append(it)
            else:
                stem_images.append(it["url"])
        for it in in_prompt:
            if it["kind"] == "img":
                prompt_images.append(it["url"])
            elif it["kind"] == "line":
                # Sometimes a stray caption or note appears inside Hot Area
                stem_lines.append(it)

        for it in between_ca_expl:
            if it["kind"] == "img":
                answer_images.append(it["url"])
        # Edge check: if prompt_images empty but stem_images has >=2 and last is prompt
        if not prompt_images and stem_images:
            prompt_images.append(stem_images.pop())
    else:
        # MCQ: parse stem vs A. B. C. D. options
        cur_opt = None
        for it in before_ca:
            if it["kind"] == "line":
                t = it["text"]
                m = re.match(r"^([A-H])\.(\s+(.*))?$", t)
                if m and (cur_opt is not None or m.group(1) == "A"):
                    key = m.group(1)
                    body = (m.group(3) or "").strip()
                    cur_opt = {"key": key, "lines": [], "image": None}
                    if body:
                        cur_opt["lines"].append({**it, "text": body, "new_block": True})
                    options.append(cur_opt)
                elif cur_opt is not None:
                    cur_opt["lines"].append(it)
                else:
                    stem_lines.append(it)
            else:
                if cur_opt is not None and cur_opt["image"] is None:
                    cur_opt["image"] = it["url"]
                else:
                    stem_images.append(it["url"])

        qtype = "multi" if len(correct_letters) > 1 else "single"

    # Parse Explanation & References
    expl_lines = []
    references = []
    in_ref = False
    for it in after_expl:
        if it["kind"] == "img":
            explanation_images.append(it["url"])
            continue
        t = it["text"]
        if t in ("Explanation:", "Section: (none)"):
            continue
        if re.match(r"^References?:?$", t, re.I):
            in_ref = True
            continue
        if re.match(r"^References?:\s*https?://", t, re.I):
            in_ref = True
            url_part = re.sub(r"^References?:\s*", "", t, flags=re.I).strip()
            references.append(url_part)
            continue
        if in_ref:
            if t.startswith(("http://", "https://")):
                references.append(t)
            elif references and " " not in t and not t.startswith("Section:"):
                # continuation of wrapped URL
                references[-1] += t
            else:
                in_ref = False
                expl_lines.append(it)
        else:
            expl_lines.append(it)

    # Deduplicate references preserving order
    seen_refs = set()
    clean_refs = []
    for r in references:
        r = r.strip().rstrip(".")
        if r.startswith("http") and r not in seen_refs:
            seen_refs.add(r)
            clean_refs.append(r)

    stem_paras = merge_wrapped_lines(stem_lines, is_zh=False)
    expl_paras = merge_wrapped_lines(expl_lines, is_zh=False)

    # Extract Box 1 / Box 2 structured summaries from explanation for hotspot/dragdrop
    boxes = []
    if qtype in ("hotspot", "dragdrop"):
        for p in expl_paras:
            bm = re.match(r"^(Box\s*\d+)\s*:\s*(.+)$", p, re.I)
            if bm:
                boxes.append({"label": bm.group(1), "valueEn": bm.group(2).strip(), "valueZh": ""})

    final_options = []
    for opt in options:
        opt_paras = merge_wrapped_lines(opt["lines"], is_zh=False)
        final_options.append({
            "key": opt["key"],
            "textEn": " ".join(opt_paras).strip(),
            "textZh": "",
            "image": opt["image"],
        })

    return {
        "sourceNum": source_num,
        "page": page,
        "type": qtype,
        "stemEn": stem_paras,
        "stemImages": stem_images,
        "options": final_options,
        "correctAnswers": correct_letters,
        "promptImages": prompt_images,
        "answerImages": answer_images,
        "boxes": boxes,
        "explanationEn": expl_paras,
        "explanationImages": explanation_images,
        "references": clean_refs,
    }


def parse_zh_question_chunk(chunk, en_q):
    """Parse matching Chinese question chunk aligned with English parsed question."""
    trimmed = []
    for it in chunk:
        if it["kind"] == "line" and is_boundary_line_zh(it["text"]):
            break
        trimmed.append(it)

    rest = trimmed[1:]
    # Strip type tag line like 热点 / 拖放 / HOTSPOT / DRAG DROP
    if rest and rest[0]["kind"] == "line" and rest[0]["text"] in ("热点", "拖放", "HOTSPOT", "DRAG DROP"):
        rest = rest[1:]

    idx_prompt_marker = None
    idx_correct = None
    idx_expl = None
    for i, it in enumerate(rest):
        if it["kind"] != "line":
            continue
        t = it["text"]
        if idx_prompt_marker is None and re.match(r"^(热点区域|选择并放置|选择与放置)[：:]?$", t):
            idx_prompt_marker = i
        if idx_correct is None and re.match(r"^正确答案[：:]", t):
            idx_correct = i
        if idx_expl is None and re.match(r"^(解释/参考|说明/参考|解释与参考)[：:]?$", t):
            idx_expl = i

    if idx_correct is None:
        idx_correct = len(rest)

    before_ca = rest[:idx_correct]
    after_expl = rest[idx_expl + 1 :] if idx_expl is not None else []

    stem_lines = []
    zh_opts = {}

    if en_q["type"] in ("hotspot", "dragdrop"):
        pre_prompt = before_ca[:idx_prompt_marker] if idx_prompt_marker is not None else before_ca
        stem_lines = [it for it in pre_prompt if it["kind"] == "line"]
    else:
        # Pre-normalize lines where multiple options share a line (e.g. Q#149, Q#150)
        expanded = []
        for it in before_ca:
            if it["kind"] != "line":
                continue
            t = it["text"]
            # Normalize machine-translated "一个。" -> "A. "
            if re.match(r"^一个[。.](\s*(.*))?$", t):
                t = re.sub(r"^一个[。.]\s*", "A. ", t)
            # Split inline options like "A. 扩展 B." or "A.总结B.项目"
            parts = re.split(r"(?=\b[A-H]\.)", t)
            if len(parts) > 1:
                for p in parts:
                    p = p.strip()
                    if p:
                        expanded.append({**it, "text": p, "new_block": True})
            else:
                expanded.append({**it, "text": t})

        cur_key = None
        for it in expanded:
            t = it["text"]
            m = re.match(r"^([A-H])\.(\s*(.*))?$", t)
            if m and (cur_key is not None or m.group(1) == "A"):
                cur_key = m.group(1)
                body = (m.group(3) or "").strip()
                zh_opts.setdefault(cur_key, [])
                if body:
                    zh_opts[cur_key].append({**it, "text": body, "new_block": True})
            elif cur_key is not None:
                zh_opts[cur_key].append(it)
            else:
                stem_lines.append(it)

    # Parse ZH explanation
    expl_lines = []
    in_ref = False
    for it in after_expl:
        if it["kind"] != "line":
            continue
        t = it["text"]
        if re.match(r"^(解释|说明)[：:]?$", t) or re.match(r"^(章节|部分)[：:]", t):
            continue
        if re.match(r"^参考[：:]?$", t):
            in_ref = True
            continue
        if in_ref:
            if t.startswith(("http://", "https://")) or (" " not in t and re.match(r"^[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+$", t)):
                continue
            else:
                in_ref = False
                expl_lines.append(it)
        else:
            expl_lines.append(it)

    stem_zh = merge_wrapped_lines(stem_lines, is_zh=True)
    expl_zh = merge_wrapped_lines(expl_lines, is_zh=True)

    # Extract ZH boxes for hotspot/dragdrop
    zh_boxes = {}
    if en_q["type"] in ("hotspot", "dragdrop"):
        for p in expl_zh:
            bm = re.match(r"^(?:框|Box)\s*(\d+)\s*[：:]\s*(.+)$", p, re.I)
            if bm:
                zh_boxes[f"Box {bm.group(1)}"] = bm.group(2).strip()

    zh_opt_texts = {}
    for k, lines in zh_opts.items():
        zh_opt_texts[k] = " ".join(merge_wrapped_lines(lines, is_zh=True)).strip()

    return stem_zh, zh_opt_texts, expl_zh, zh_boxes


# Manual cleanups for the 8 PDF machine-translation layout glitches identified during audit
MANUAL_ZH_OPTION_FIXES = {
    3: {
        "C": "配置部署使用 latest 标签。",
        "D": "通过使用其 SHA 摘要来识别镜像。",
    },
    79: {
        "A": "KeyVault:mykeyvault;Secret:token",
        "B": "App:Settings:Secret:mykeyvault:token",
        "C": "@Microsoft.KeyVault(SecretUri=https://mykeyvault.vault.azure.net/secrets/token/)",
        "D": "AZUREKVCONNSTR_https://mykeyvault.vault.azure.net/secrets/token/",
    },
    102: {
        "A": "将危险消息的 SessionID 属性的值分配给 ReplyToSessionId 属性。",
        "B": "将危险消息的 MessageId 属性的值分配给 SequenceNumber 属性。",
        "C": "将危险消息的 SequenceNumber 属性的值分配给 DeliveryCount 属性。",
        "D": "将危险消息的 SessionID 属性的值分配给 SequenceNumber 属性。",
        "E": "将危险消息的 MessageId 属性的值分配给 DeliveryCount 属性。",
        "F": "将危险消息的 MessageId 属性的值分配给 CorrelationId 属性。",
    },
    103: {
        "A": "subscriptionClient = new SubscriptionClient(ServiceBusConnectionString, TopicName, SubscriptionName);",
        "B": "subscriptionClient.RegisterMessageHandler(ProcessMessagesAsync, messageHandlerOptions);",
        "C": "await subscriptionClient.AddRuleAsync(new RuleDescription(RuleDescription.DefaultRuleName, new TrueFilter()));",
        "D": "await subscriptionClient.CloseAsync();",
    },
    108: {
        "A": "",
        "B": "",
        "C": "",
        "D": "",
    },
    115: {
        "D": "为所有容器使用单个环境。",
        "E": "使用私有容器注册表镜像，并为所有容器使用单一镜像。",
    },
    126: {
        "C": "在部署期间导出机密。",
        "D": "分配一个系统分配的托管身份。",
    },
    149: {
        "A": "extend（扩展）",
        "B": "summarize（汇总）",
        "C": "join（连接）",
        "D": "where（筛选）",
        "E": "distinct（去重）",
    },
    150: {
        "A": "summarize（汇总）",
        "B": "project（投影）",
        "C": "distinct（去重）",
        "D": "where（筛选）",
    },
}


def main():
    doc = fitz.open(PDF_PATH)
    en_items = extract_column_items(doc, is_right=False)
    zh_items = extract_column_items(doc, is_right=True)

    case_studies = extract_case_studies(en_items, zh_items)

    # Track current domain, sourceSet, and caseStudyId while scanning EN items
    en_q_positions = []
    cur_domain = None
    cur_set = None
    cur_case = None
    for idx, it in enumerate(en_items):
        if it["kind"] != "line":
            continue
        t = it["text"]
        if t.lower() in DOMAIN_EN_TO_ID:
            cur_domain = DOMAIN_EN_TO_ID[t.lower()]
        elif re.match(r"^Testlet\s+\d+$", t):
            cur_set = t
            # Look ahead ~30 lines to see whether Fabrikam or Proseware
            look = " ".join(
                en_items[j]["text"]
                for j in range(idx + 1, min(len(en_items), idx + 45))
                if en_items[j]["kind"] == "line"
            )
            if "Fabrikam" in look:
                cur_case = "fabrikam"
            elif "Proseware" in look:
                cur_case = "proseware"
            else:
                raise RuntimeError(f"Unknown case study at p.{it['page']}")
        elif re.match(r"^Question Set\s+\d+$", t):
            cur_set = t
            cur_case = None
        elif re.match(r"^QUESTION\s+\d+$", t):
            en_q_positions.append((idx, cur_domain, cur_set, cur_case))

    zh_q_indices = [
        idx
        for idx, it in enumerate(zh_items)
        if it["kind"] == "line" and re.match(r"^问题\s*\d+$", it["text"])
    ]

    assert len(en_q_positions) == 174, f"Expected 174 EN questions, got {len(en_q_positions)}"
    assert len(zh_q_indices) == 174, f"Expected 174 ZH questions, got {len(zh_q_indices)}"

    questions = []
    for qi in range(174):
        qid = qi + 1
        en_start, domain_id, source_set, case_id = en_q_positions[qi]
        en_end = en_q_positions[qi + 1][0] if qi + 1 < 174 else len(en_items)
        zh_start = zh_q_indices[qi]
        zh_end = zh_q_indices[qi + 1] if qi + 1 < 174 else len(zh_items)

        en_q = parse_en_question_chunk(en_items[en_start:en_end])
        stem_zh, zh_opt_texts, expl_zh, zh_boxes = parse_zh_question_chunk(zh_items[zh_start:zh_end], en_q)

        # Merge Chinese options
        manual_fix = MANUAL_ZH_OPTION_FIXES.get(qid, {})
        for opt in en_q["options"]:
            k = opt["key"]
            if k in manual_fix:
                opt["textZh"] = manual_fix[k]
            else:
                opt["textZh"] = zh_opt_texts.get(k, "")
            # Remove image key if None to keep JSON compact
            if opt["image"] is None:
                del opt["image"]

        # Merge Chinese box translations
        for box in en_q["boxes"]:
            lbl = box["label"]
            num = re.search(r"\d+", lbl).group()
            box["valueZh"] = zh_boxes.get(f"Box {num}", "")

        # Special clean stem fix for Q#103 where option A leaked into stem in ZH
        if qid == 103:
            stem_zh = [p for p in stem_zh if not p.startswith("subscriptionClient = new SubscriptionClient")]

        q_obj = {
            "id": qid,
            "domainId": domain_id,
            "sourceSet": source_set,
            "sourceNum": en_q["sourceNum"],
            "caseStudyId": case_id,
            "type": en_q["type"],
            "selectCount": len(en_q["correctAnswers"]) if en_q["type"] in ("single", "multi") else len(en_q["boxes"]),
            "page": en_q["page"],
            "stemEn": en_q["stemEn"],
            "stemZh": stem_zh,
            "stemImages": en_q["stemImages"],
            "options": en_q["options"],
            "correctAnswers": en_q["correctAnswers"],
            "promptImages": en_q["promptImages"],
            "answerImages": en_q["answerImages"],
            "boxes": en_q["boxes"],
            "explanationEn": en_q["explanationEn"],
            "explanationZh": expl_zh,
            "explanationImages": en_q["explanationImages"],
            "references": en_q["references"],
        }
        questions.append(q_obj)

    # Update domain counts
    domains_out = []
    for d in DOMAINS:
        cnt = sum(1 for q in questions if q["domainId"] == d["id"])
        domains_out.append({**d, "questionCount": cnt})

    payload = {
        "meta": {
            "examCode": "AI-200",
            "titleEn": "Developing AI Cloud Solutions on Azure",
            "titleZh": "在 Azure 上开发 AI 云解决方案",
            "totalQuestions": len(questions),
        },
        "domains": domains_out,
        "caseStudies": case_studies,
        "questions": questions,
    }

    DATA_OUT.parent.mkdir(parents=True, exist_ok=True)
    DATA_OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # ================= STRICT VERIFICATION =================
    raw_json = DATA_OUT.read_text(encoding="utf-8")
    assert "学习小店" not in raw_json, "Watermark leaked into JSON!"

    issues = []
    for q in questions:
        if not q["stemEn"]:
            issues.append(f"Q#{q['id']} empty stemEn")
        if not q["stemZh"]:
            issues.append(f"Q#{q['id']} empty stemZh")
        if not q["explanationEn"]:
            issues.append(f"Q#{q['id']} empty explanationEn")
        if not q["explanationZh"]:
            issues.append(f"Q#{q['id']} empty explanationZh")
        if q["type"] in ("single", "multi"):
            if len(q["options"]) < 2:
                issues.append(f"Q#{q['id']} <2 options")
            keys = {o["key"] for o in q["options"]}
            for ca in q["correctAnswers"]:
                if ca not in keys:
                    issues.append(f"Q#{q['id']} answer {ca} not in {keys}")
            for o in q["options"]:
                if not o["textEn"] and not o.get("image"):
                    issues.append(f"Q#{q['id']} opt {o['key']} empty EN & no image")
                if not o["textZh"] and not o.get("image"):
                    issues.append(f"Q#{q['id']} opt {o['key']} empty ZH & no image")
        else:
            if not q["promptImages"]:
                issues.append(f"Q#{q['id']} ({q['type']}) missing promptImages")
            if not q["answerImages"]:
                issues.append(f"Q#{q['id']} ({q['type']}) missing answerImages")

    img_files = list(IMG_DIR.glob("*"))
    total_img_mb = sum(f.stat().st_size for f in img_files) / (1024 * 1024)
    print(f"SUCCESS: Extracted {len(questions)} questions -> {DATA_OUT}")
    print(f"JSON size: {DATA_OUT.stat().st_size / 1024:.1f} KB")
    print(f"Unique images saved: {len(img_files)} ({total_img_mb:.2f} MB)")
    print("Domains:", [(d["id"], d["questionCount"]) for d in domains_out])
    print("Case studies:", [(c["id"], len(c["sections"]), [len(s["paragraphsEn"]) for s in c["sections"]], [len(s["paragraphsZh"]) for s in c["sections"]]) for c in case_studies])
    print("Type counts:", {t: sum(1 for q in questions if q["type"] == t) for t in ("single", "multi", "hotspot", "dragdrop")})
    print("Case study linked Qs:", {c["id"]: sum(1 for q in questions if q["caseStudyId"] == c["id"]) for c in case_studies})
    print(f"Validation issues ({len(issues)}):")
    for iss in issues[:30]:
        print("  !", iss)


if __name__ == "__main__":
    main()
