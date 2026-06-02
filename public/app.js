const state = {
  workbook: null,
  activeSheet: null,
  query: "",
  visibleMatches: [],
  visibleRows: [],
  selected: new Map(),
  highlightedKey: "",
  dragSelect: null
};

const els = {
  dataStatus: document.querySelector("#dataStatus"),
  refreshDataBtn: document.querySelector("#refreshDataBtn"),
  workbookFileInput: document.querySelector("#workbookFileInput"),
  searchInput: document.querySelector("#searchInput"),
  searchBtn: document.querySelector("#searchBtn"),
  clearSearchBtn: document.querySelector("#clearSearchBtn"),
  resultCount: document.querySelector("#resultCount"),
  searchResults: document.querySelector("#searchResults"),
  activeSheetTitle: document.querySelector("#activeSheetTitle"),
  activeSheetMeta: document.querySelector("#activeSheetMeta"),
  sheetTabs: document.querySelector("#sheetTabs"),
  selectVisibleBtn: document.querySelector("#selectVisibleBtn"),
  clearSelectedBtn: document.querySelector("#clearSelectedBtn"),
  tableHead: document.querySelector("#tableHead"),
  tableBody: document.querySelector("#tableBody"),
  selectedCount: document.querySelector("#selectedCount"),
  clearSelectedPanelBtn: document.querySelector("#clearSelectedPanelBtn"),
  selectedRows: document.querySelector("#selectedRows"),
  generatedOutput: document.querySelector("#generatedOutput"),
  copyGeneratedBtn: document.querySelector("#copyGeneratedBtn"),
  submitPreview: document.querySelector("#submitPreview"),
  copySubmitPreviewBtn: document.querySelector("#copySubmitPreviewBtn"),
  sqlDraftOutput: document.querySelector("#sqlDraftOutput"),
  copySqlDraftBtn: document.querySelector("#copySqlDraftBtn")
};

const outputDefaults = {
  groupId: "wr9rVFCwAA4YjmtpdiRpS6ggr4viHk3w",
  imRoomId: "R:10698543807350874",
  imBotId: "1688857568819694",
  agentName: "鱼泡直聘-杨飘",
  customerName: "P30",
  customerImContactId: "7881300434229444",
  customerCpUserId: "wm9rVFCwAA-W4UZfMVtrFwe0lWCWgwJQ"
};

init();

async function init() {
  bindEvents();
  await loadWorkbookData();
}

async function loadWorkbookData(options = {}) {
  try {
    const response = await fetch(`/data/agent-data.json?t=${Date.now()}`);
    if (!response.ok) {
      throw new Error("表格数据未生成，请先运行 npm run build:data");
    }
    const previousSheetName = state.activeSheet?.name;
    state.workbook = await response.json();
    state.activeSheet = state.workbook.sheets.find((sheet) => sheet.name === previousSheetName)
      || state.workbook.sheets.at(-1)
      || null;
    if (options.clearSelection) {
      state.selected.clear();
      state.highlightedKey = "";
    }
    renderShell();
  } catch (error) {
    els.dataStatus.textContent = error.message;
    els.searchResults.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.query = els.searchInput.value.trim();
    applySearch();
  });

  els.searchBtn.addEventListener("click", applySearch);

  els.clearSearchBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    state.query = "";
    applySearch();
  });

  els.refreshDataBtn.addEventListener("click", () => {
    els.workbookFileInput.value = "";
    els.workbookFileInput.click();
  });

  els.workbookFileInput.addEventListener("change", () => {
    const file = els.workbookFileInput.files?.[0];
    if (file) {
      refreshWorkbook(file);
    }
  });

  els.selectVisibleBtn.addEventListener("click", () => {
    for (const row of state.visibleRows) {
      state.selected.set(rowKey(state.activeSheet.name, row.rowNumber), {
        sheetName: state.activeSheet.name,
        headers: state.activeSheet.headers,
        row
      });
    }
    renderTable();
    renderSelection();
  });

  els.clearSelectedBtn.addEventListener("click", () => {
    clearSelectedRows();
  });

  els.clearSelectedPanelBtn.addEventListener("click", clearSelectedRows);

  els.copyGeneratedBtn.addEventListener("click", async () => {
    const text = els.generatedOutput.value;
    if (!text) {
      return;
    }
    await copyTextWithFeedback(els.copyGeneratedBtn, text);
  });

  els.copySubmitPreviewBtn.addEventListener("click", async () => {
    const preview = buildSubmitPreview(els.generatedOutput.value);
    if (!preview) {
      return;
    }
    await copyTextWithFeedback(els.copySubmitPreviewBtn, JSON.stringify(preview, null, 2));
  });

  els.copySqlDraftBtn.addEventListener("click", async () => {
    const text = els.sqlDraftOutput.value;
    if (!text) {
      return;
    }
    await copyTextWithFeedback(els.copySqlDraftBtn, text);
  });

  els.generatedOutput.addEventListener("input", renderSubmitPreview);

  els.sqlDraftOutput.addEventListener("input", () => {
    els.copySqlDraftBtn.disabled = !els.sqlDraftOutput.value;
  });

  window.addEventListener("pointerup", () => {
    state.dragSelect = null;
  });
}

function clearSelectedRows() {
  state.selected.clear();
  renderTable();
  renderSelection();
}

async function refreshWorkbook(file) {
  if (!isXlsxFile(file)) {
    els.dataStatus.textContent = "表格格式不对，请选择 .xlsx 格式文件";
    return;
  }
  const originalText = els.refreshDataBtn.textContent;
  els.refreshDataBtn.disabled = true;
  els.refreshDataBtn.textContent = "更新中";
  els.dataStatus.textContent = `正在更新表格：${file.name}`;
  try {
    const formData = new FormData();
    formData.append("workbook", file);
    const response = await fetch("/api/refresh", {
      method: "POST",
      body: formData
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "更新失败");
    }
    await loadWorkbookData({ clearSelection: true });
  } catch (error) {
    els.dataStatus.textContent = error.message;
  } finally {
    els.refreshDataBtn.disabled = false;
    els.refreshDataBtn.textContent = originalText;
  }
}

function isXlsxFile(file) {
  return Boolean(file?.name && /\.xlsx$/i.test(file.name));
}

function renderShell() {
  const sheets = state.workbook.sheets;
  els.dataStatus.innerHTML = [
    `刷新时间：${escapeHtml(state.workbook.generatedAt || "-")}`,
    `表格更新：${escapeHtml(state.workbook.sourceCreatedAt || "-")}`
  ].join("<br>");
  renderSheetTabs();
  applySearch();
}

function renderSheetTabs() {
  els.sheetTabs.innerHTML = [...state.workbook.sheets].reverse().map((sheet) => {
    const active = sheet.name === state.activeSheet?.name ? " active" : "";
    return `<button class="sheet-tab${active}" type="button" data-sheet-name="${escapeHtml(sheet.name)}">${escapeHtml(sheet.name)}<span>${sheet.rowCount}</span></button>`;
  }).join("");

  for (const button of els.sheetTabs.querySelectorAll(".sheet-tab")) {
    button.addEventListener("click", () => {
      const sheet = state.workbook.sheets.find((candidate) => candidate.name === button.dataset.sheetName);
      if (!sheet) {
        return;
      }
      state.activeSheet = sheet;
      state.highlightedKey = "";
      applySearch();
    });
  }
}

function applySearch() {
  if (!state.activeSheet) {
    return;
  }

  const query = normalizeText(state.query);
  state.visibleMatches = [];
  if (query) {
    for (const sheet of state.workbook.sheets) {
      for (const row of sheet.rows) {
        if (matchesQuery(row, query)) {
          state.visibleMatches.push({ sheetName: sheet.name, sheet, row });
        }
      }
    }
  }
  state.visibleRows = state.activeSheet.rows;

  els.resultCount.textContent = state.visibleMatches.length;
  els.activeSheetTitle.textContent = state.activeSheet.name;
  els.activeSheetMeta.textContent = query
    ? `${state.activeSheet.rowCount} 行，搜索命中 ${state.visibleMatches.length} 行`
    : `${state.activeSheet.rowCount} 行，当前显示全部行`;

  renderSheetTabs();
  renderSearchResults();
  renderTable();
  renderSelection();
}

function matchesQuery(row, query) {
  return normalizeText(row.searchText).includes(query);
}

function renderSearchResults() {
  if (!state.query) {
    els.searchResults.innerHTML = `<div class="empty-state">输入关键词后显示定位结果</div>`;
    return;
  }

  if (!state.visibleMatches.length) {
    els.searchResults.innerHTML = `<div class="empty-state">没有匹配内容</div>`;
    return;
  }

  const rows = state.visibleMatches.slice(0, 200).map((match) => {
    const key = rowKey(match.sheetName, match.row.rowNumber);
    const preview = bestPreview(match.sheet.headers, match.row);
    const active = key === state.highlightedKey ? " active" : "";
    return `
      <article class="result-item${active}" data-row-key="${escapeHtml(key)}" data-sheet-name="${escapeHtml(match.sheetName)}" data-row-number="${match.row.rowNumber}">
        <button type="button">
          <strong>${escapeHtml(match.sheetName)} #${match.row.rowNumber}</strong>
          <span>${highlight(preview, state.query)}</span>
        </button>
      </article>
    `;
  }).join("");

  const tail = state.visibleMatches.length > 200
    ? `<div class="result-tail">仅展示前 200 条，点击结果可定位到表格行。</div>`
    : "";
  els.searchResults.innerHTML = rows + tail;

  for (const item of els.searchResults.querySelectorAll(".result-item")) {
    const sheetName = item.dataset.sheetName;
    const rowNumber = Number(item.dataset.rowNumber);
    item.addEventListener("click", () => focusRow(sheetName, rowNumber));
  }
}

function renderTable() {
  const headers = state.activeSheet.headers;
  els.tableHead.innerHTML = `
    <tr>
      <th class="row-col">行号</th>
      ${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}
    </tr>
  `;

  if (!state.visibleRows.length) {
    const message = state.visibleMatches.length ? "当前 tab 没有命中，点击左侧结果可切换定位" : "没有匹配内容";
    els.tableBody.innerHTML = `<tr><td class="empty-table" colspan="${headers.length + 1}">${message}</td></tr>`;
    return;
  }

  const copyableColumnIndex = headers.findIndex((header) => header === "消息内容(正式发送的)");
  els.tableBody.innerHTML = state.visibleRows.map((row) => {
    const key = rowKey(state.activeSheet.name, row.rowNumber);
    const classes = [
      key === state.highlightedKey ? "highlight-row" : "",
      state.selected.has(key) ? "selected-row" : ""
    ].filter(Boolean).join(" ");
    const classAttr = classes ? ` class="${classes}"` : "";
    return `
      <tr id="${domRowId(row.rowNumber)}"${classAttr} data-row-number="${row.rowNumber}">
        <td class="row-col">${row.rowNumber}</td>
        ${row.values.map((value, index) => renderTableCell(value, index, copyableColumnIndex)).join("")}
      </tr>
    `;
  }).join("");

  for (const button of els.tableBody.querySelectorAll(".cell-copy-btn")) {
    button.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    button.addEventListener("click", async (event) => {
      event.stopPropagation();
      const tableRow = button.closest("tr[data-row-number]");
      const rowNumber = Number(tableRow?.dataset.rowNumber);
      const row = state.visibleRows.find((candidate) => candidate.rowNumber === rowNumber);
      const text = row?.values[copyableColumnIndex] || "";
      await copyTextWithFeedback(button, text);
    });
  }

  for (const tableRow of els.tableBody.querySelectorAll("tr[data-row-number]")) {
    tableRow.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      const match = matchFromTableRow(tableRow);
      if (!match) {
        return;
      }
      const key = rowKey(match.sheetName, match.row.rowNumber);
      const shouldSelect = !state.selected.has(key);
      state.dragSelect = { shouldSelect, touched: new Set() };
      applyRowSelection(match, shouldSelect);
      state.dragSelect.touched.add(key);
      updateTableRowSelection(tableRow, shouldSelect);
      renderSelection();
    });

    tableRow.addEventListener("pointerenter", () => {
      if (!state.dragSelect) {
        return;
      }
      const match = matchFromTableRow(tableRow);
      if (!match) {
        return;
      }
      const key = rowKey(match.sheetName, match.row.rowNumber);
      if (state.dragSelect.touched.has(key)) {
        return;
      }
      applyRowSelection(match, state.dragSelect.shouldSelect);
      state.dragSelect.touched.add(key);
      updateTableRowSelection(tableRow, state.dragSelect.shouldSelect);
      renderSelection();
    });
  }
}

function renderTableCell(value, index, copyableColumnIndex) {
  if (index !== copyableColumnIndex) {
    return `<td>${highlight(value, state.query)}</td>`;
  }
  return `<td class="copyable-cell"><button class="cell-copy-btn" type="button" aria-label="复制当前单元格内容">复制</button>${highlight(value, state.query)}</td>`;
}

function renderSelection() {
  const selected = Array.from(state.selected.values());
  els.selectedCount.textContent = selected.length;

  if (!selected.length) {
    els.selectedRows.innerHTML = `<div class="empty-state">点击表格行选择内容，按住滑过多行可批量选择</div>`;
    els.generatedOutput.value = "";
    renderSqlDraft(selected);
    renderSubmitPreview();
    return;
  }

  els.selectedRows.innerHTML = selected.map((item) => {
    const key = rowKey(item.sheetName, item.row.rowNumber);
    const fields = selectedRecordFields(item);
    return `
      <article class="selected-item">
        <button type="button" data-remove-key="${escapeHtml(key)}">移除</button>
        <strong>${escapeHtml(item.sheetName)} #${item.row.rowNumber}</strong>
        <dl class="selected-record">
          <div>
            <dt>消息发送方</dt>
            <dd>${escapeHtml(fields.sender)}</dd>
          </div>
          <div>
            <dt>发送时间</dt>
            <dd>${escapeHtml(fields.sentAt)}</dd>
          </div>
          <div>
            <dt>消息内容</dt>
            <dd>${escapeHtml(fields.content)}</dd>
          </div>
        </dl>
      </article>
    `;
  }).join("");

  for (const button of els.selectedRows.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      state.selected.delete(button.dataset.removeKey);
      renderSearchResults();
      renderTable();
      renderSelection();
    });
  }

  els.generatedOutput.value = buildGeneratedContent(selected);
  renderSqlDraft(selected);
  renderSubmitPreview();
}

function selectedRecordFields(item) {
  return {
    sender: valueByHeader(item, ["消息发送方"]) || "-",
    sentAt: valueByHeader(item, ["发送时间"]) || "-",
    content: valueByHeader(item, ["消息内容(正式发送的)", "消息内容"]) || "-"
  };
}

function buildGeneratedContent(selected) {
  const records = selected.map((item) => {
    const fields = selectedRecordFields(item);
    return {
      ...fields,
      senderRaw: fields.sender
    };
  });
  const latestStartIndex = findLatestUserMessageStart(records);
  const recentRecords = records.slice(0, latestStartIndex);
  const latestUserRecords = records.slice(latestStartIndex);
  const lines = [
    `【你的客服名称】${outputDefaults.agentName}`,
    "【最近对话】",
    ...recentRecords.map(formatRecentRecord),
    "【用户最新消息】",
    ...latestUserRecords.map(formatLatestUserRecord)
  ];
  return lines.join("\n");
}

function findLatestUserMessageStart(records) {
  let index = records.length;
  while (index > 0 && isUserSender(records[index - 1].senderRaw)) {
    index -= 1;
  }
  return index;
}

function isUserSender(sender) {
  return String(sender || "").includes("用户消息");
}

function formatRecentRecord(record) {
  const sender = isUserSender(record.senderRaw)
    ? `客户(imContactId:${outputDefaults.customerImContactId}, cpUserId:${outputDefaults.customerCpUserId})`
    : record.senderRaw;
  return `[${sender}: ${record.sentAt}] ${record.content}`;
}

function formatLatestUserRecord(record) {
  return `[${outputDefaults.customerName}(imContactId:${outputDefaults.customerImContactId}, cpUserId:${outputDefaults.customerCpUserId})] ${record.content}`;
}

function renderSubmitPreview() {
  const preview = buildSubmitPreview(els.generatedOutput.value);
  if (!preview) {
    els.submitPreview.innerHTML = `<div class="empty-state">选择内容后，这里会生成历史记录预置数据和 CpJuZiMessage 最新消息。</div>`;
    return;
  }

  els.submitPreview.innerHTML = `
    <div class="preview-summary">
      <div><span>历史预置</span><strong>${preview.historyRecords.length}</strong></div>
      <div><span>最新消息</span><strong>${preview.cpJuZiMessages.length}</strong></div>
    </div>
    <details open>
      <summary>历史记录预置数据 agent_chat_record</summary>
      <pre>${escapeHtml(JSON.stringify(preview.historyRecords, null, 2))}</pre>
    </details>
    <details open>
      <summary>CpJuZiMessage 最新消息</summary>
      <pre>${escapeHtml(JSON.stringify(preview.cpJuZiMessages, null, 2))}</pre>
    </details>
    <details>
      <summary>完整预览 JSON</summary>
      <pre>${escapeHtml(JSON.stringify(preview, null, 2))}</pre>
    </details>
  `;
}

function buildSubmitPreview(text) {
  const parsed = parseGeneratedContent(text);
  if (!parsed) {
    return null;
  }
  const turnId = `case-tools-${Date.now()}`;
  const generatedAt = new Date().toISOString();
  const historyRecords = parsed.recentRecords.map((record, index) => buildHistoryRecord(record, index));
  const cpJuZiMessages = parsed.latestRecords.map((record, index) => buildCpJuZiMessage(record, index));
  return {
    mode: "preview-only",
    warning: "仅生成预览数据，未写入测试库，未发送MQ。",
    generatedAt,
    defaults: outputDefaults,
    suggestedTurnId: turnId,
    historyRecords,
    cpJuZiMessages
  };
}

function renderSqlDraft(selected) {
  const sql = buildAgentChatRecordSql(selected);
  els.sqlDraftOutput.value = sql;
  els.copySqlDraftBtn.disabled = !sql;
}

function buildAgentChatRecordSql(selected) {
  if (!selected.length) {
    return "";
  }
  const turnId = `case-tools-${Date.now()}`;
  const timeShiftMs = calculateTimeShiftMs(selected);
  const rows = selected.map((item) => {
    const fields = recordFieldsForSql(item);
    const type = messageTypeFromSender(fields.sender);
    const identity = identityForSender(fields.sender);
    const contents = resolveSqlContents(fields);
    const times = shiftSqlTimes(resolveSqlTimes(fields), timeShiftMs);
    return [
      outputDefaults.groupId,
      turnId,
      sourceFromSender(fields.sender),
      identity.cpUserId,
      identity.imContactId,
      outputDefaults.imBotId,
      type,
      contents.originalContents,
      statusFromAdopt(fields.adoptReply),
      times.sentAt,
      times.sentAt ? randomHex32() : null,
      contents.contents,
      finishTypeFromAiType(fields.aiProcessType),
      times.createdAt,
      operatorFromSender(fields.sender),
      times.updatedAt,
      operatorFromSender(fields.sender),
      0,
      3
    ];
  });
  const columns = [
    "group_id",
    "turn_id",
    "source",
    "cp_user_id",
    "im_contact_id",
    "im_bot_id",
    "type",
    "original_contents",
    "status",
    "sent_at",
    "message_id",
    "contents",
    "finish_type",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "deleted",
    "review_status"
  ];
  return [
    `INSERT INTO crm.agent_chat_record (${columns.map((column) => `\`${column}\``).join(", ")}) VALUES`,
    rows.map((row) => `  (${row.map(sqlValue).join(", ")})`).join(",\n") + ";"
  ].join("\n");
}

function recordFieldsForSql(item) {
  const formalContent = valueByHeader(item, ["消息内容(正式发送的)", "消息内容"]);
  return {
    sender: valueByHeader(item, ["消息发送方"]),
    sentAt: valueByHeader(item, ["发送时间"]),
    formalContent,
    aiOriginal: valueByHeader(item, ["AI生成的原始回复"]),
    aiRemark: valueByHeader(item, ["AI处理备注"]),
    adoptReply: valueByHeader(item, ["人工是否采纳回复", "人工是否采纳"]),
    aiProcessType: valueByHeader(item, ["AI处理类型"]),
    aiProcessTime: valueByHeader(item, ["AI处理时间"]),
    createdAt: valueByHeader(item, ["created_at"])
  };
}

function resolveSqlContents(fields) {
  const formalContent = cleanCell(fields.formalContent);
  const aiOriginal = cleanCell(fields.aiOriginal);
  const aiRemark = cleanCell(fields.aiRemark);

  if (formalContent && aiOriginal) {
    return {
      contents: formalContent,
      originalContents: aiOriginal
    };
  }
  if (formalContent && aiRemark) {
    return {
      contents: formalContent,
      originalContents: aiRemark
    };
  }
  if (formalContent) {
    return {
      contents: formalContent,
      originalContents: null
    };
  }
  if (aiOriginal) {
    return {
      contents: aiOriginal,
      originalContents: null
    };
  }
  return {
    contents: aiRemark || null,
    originalContents: null
  };
}

function resolveSqlTimes(fields) {
  const sentAt = cleanCell(fields.sentAt) || null;
  const rowCreatedAt = cleanCell(fields.createdAt) || null;
  const aiProcessTime = cleanCell(fields.aiProcessTime) || null;

  if (rowCreatedAt) {
    return {
      sentAt,
      createdAt: rowCreatedAt,
      updatedAt: sentAt || rowCreatedAt
    };
  }

  if (aiProcessTime && sentAt) {
    return {
      sentAt,
      createdAt: aiProcessTime,
      updatedAt: sentAt
    };
  }
  if (aiProcessTime) {
    return {
      sentAt: null,
      createdAt: aiProcessTime,
      updatedAt: aiProcessTime
    };
  }
  if (sentAt) {
    return {
      sentAt,
      createdAt: sentAt,
      updatedAt: sentAt
    };
  }
  return {
    sentAt: null,
    createdAt: null,
    updatedAt: null
  };
}

function calculateTimeShiftMs(selected) {
  const lastItem = selected.at(-1);
  if (!lastItem) {
    return 0;
  }
  const fields = recordFieldsForSql(lastItem);
  const anchorTime = latestTimeMs([
    fields.sentAt,
    fields.createdAt,
    fields.aiProcessTime
  ]);
  if (anchorTime === null) {
    return 0;
  }
  return Date.now() - anchorTime;
}

function shiftSqlTimes(times, shiftMs) {
  if (!shiftMs) {
    return times;
  }
  return {
    sentAt: shiftDateTime(times.sentAt, shiftMs),
    createdAt: shiftDateTime(times.createdAt, shiftMs),
    updatedAt: shiftDateTime(times.updatedAt, shiftMs)
  };
}

function latestTimeMs(values) {
  const timestamps = values
    .map(parseDateTimeMs)
    .filter((value) => value !== null);
  if (!timestamps.length) {
    return null;
  }
  return Math.max(...timestamps);
}

function shiftDateTime(value, shiftMs) {
  const time = parseDateTimeMs(value);
  if (time === null) {
    return value || null;
  }
  return formatDateTime(new Date(time + shiftMs));
}

function parseDateTimeMs(value) {
  const text = cleanCell(value);
  if (!text) {
    return null;
  }
  const normalized = text.replace(/\//g, "-");
  const match = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!match) {
    const fallback = Date.parse(text);
    return Number.isNaN(fallback) ? null : fallback;
  }
  const [, year, month, day, hour = "0", minute = "0", second = "0"] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );
  const time = date.getTime();
  return Number.isNaN(time) ? null : time;
}

function messageTypeFromSender(sender) {
  const text = String(sender || "");
  if (text.includes("Agent消息")) {
    return 1;
  }
  if (text.includes("互动专员") || text.includes("人工客服")) {
    return 2;
  }
  return 0;
}

function sourceFromSender(sender) {
  return messageTypeFromSender(sender) === 1 ? 0 : 1;
}

function statusFromAdopt(value) {
  const text = cleanCell(value);
  if (!text) {
    return 1;
  }
  if (text.includes("待处理")) {
    return 0;
  }
  if (text.includes("忽略")) {
    return 2;
  }
  if (text.includes("确认采纳") || text.includes("确认发送") || text.includes("修改发送")) {
    return 1;
  }
  return 1;
}

function finishTypeFromAiType(value) {
  const text = cleanCell(value);
  if (text.includes("正常回复")) {
    return "REPLIED";
  }
  if (text.includes("主动不回复")) {
    return "NO_REPLY";
  }
  if (text.includes("已转人工")) {
    return "TRANSFERRED_HUMAN";
  }
  if (text.includes("处理异常")) {
    return "ERROR";
  }
  return null;
}

function identityForSender(sender) {
  const type = messageTypeFromSender(sender);
  if (type === 0) {
    return {
      cpUserId: outputDefaults.customerCpUserId,
      imContactId: outputDefaults.customerImContactId
    };
  }
  if (type === 1) {
    return {
      cpUserId: "",
      imContactId: ""
    };
  }
  return {
    cpUserId: "",
    imContactId: outputDefaults.imBotId
  };
}

function operatorFromSender(sender) {
  const type = messageTypeFromSender(sender);
  if (type === 1) {
    return "coordinator";
  }
  if (type === 2) {
    return "杨飘(eaeeed7d)";
  }
  return outputDefaults.customerImContactId;
}

function randomHex32() {
  const bytes = new Uint8Array(16);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cleanCell(value) {
  return String(value || "").trim();
}

function sqlValue(value) {
  if (value === null || value === undefined || value === "") {
    return value === "" ? "''" : "NULL";
  }
  if (typeof value === "number") {
    return String(value);
  }
  return `'${String(value).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
}

function formatDateTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join("-") + " " + [
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds())
  ].join(":");
}

function parseGeneratedContent(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    return null;
  }

  let section = "";
  const recentRecords = [];
  const latestRecords = [];
  for (const line of lines) {
    if (line.startsWith("【你的客服名称】")) {
      continue;
    }
    if (line === "【最近对话】") {
      section = "recent";
      continue;
    }
    if (line === "【用户最新消息】") {
      section = "latest";
      continue;
    }

    const record = section === "latest"
      ? parseLatestLine(line)
      : parseRecentLine(line);
    if (!record) {
      continue;
    }
    if (section === "latest") {
      latestRecords.push(record);
    } else if (section === "recent") {
      recentRecords.push(record);
    }
  }

  if (!recentRecords.length && !latestRecords.length) {
    return null;
  }
  return { recentRecords, latestRecords };
}

function parseRecentLine(line) {
  const match = line.match(/^\[(.+?):\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})]\s*([\s\S]*)$/);
  if (!match) {
    return null;
  }
  const sender = normalizeSender(match[1]);
  return {
    ...sender,
    sentAt: match[2],
    content: match[3]
  };
}

function parseLatestLine(line) {
  const match = line.match(/^\[(.+?)(?:\(imContactId:([^,]+),\s*cpUserId:([^)]+)\))?]\s*([\s\S]*)$/);
  if (!match) {
    return null;
  }
  return {
    type: 0,
    senderRole: "user",
    senderLabel: match[1],
    userName: match[1],
    imContactId: cleanId(match[2]) || outputDefaults.customerImContactId,
    cpUserId: cleanId(match[3]) || outputDefaults.customerCpUserId,
    content: match[4]
  };
}

function normalizeSender(label) {
  const customerMatch = label.match(/^客户\(imContactId:([^,]+),\s*cpUserId:([^)]+)\)$/);
  if (customerMatch) {
    return {
      type: 0,
      senderRole: "user",
      senderLabel: label,
      imContactId: cleanId(customerMatch[1]) || outputDefaults.customerImContactId,
      cpUserId: cleanId(customerMatch[2]) || outputDefaults.customerCpUserId
    };
  }
  if (label.includes("Agent消息")) {
    return {
      type: 1,
      senderRole: "agent",
      senderLabel: "Agent消息",
      imContactId: outputDefaults.imBotId,
      cpUserId: ""
    };
  }
  if (label.includes("互动专员") || label.includes("人工客服")) {
    return {
      type: 2,
      senderRole: "staff",
      senderLabel: label,
      imContactId: "staff-from-case-tools",
      cpUserId: ""
    };
  }
  return {
    type: 0,
    senderRole: "user",
    senderLabel: label,
    imContactId: outputDefaults.customerImContactId,
    cpUserId: outputDefaults.customerCpUserId
  };
}

function buildHistoryRecord(record, index) {
  return {
    groupId: outputDefaults.groupId,
    imBotId: outputDefaults.imBotId,
    imContactId: record.imContactId,
    cpUserId: record.cpUserId,
    type: record.type,
    typeDesc: chatRecordTypeDesc(record.type),
    status: 1,
    statusDesc: "SENT",
    contents: record.content,
    sentAt: record.sentAt,
    source: 1,
    sourceDesc: "ACTIVE",
    messageId: `case-tools-history-${Date.now()}-${index + 1}`,
    operator: "case-tools-preview",
    insertCommonFieldOperator: record.imContactId
  };
}

function buildCpJuZiMessage(record, index) {
  return {
    id: null,
    avatar: "",
    botId: outputDefaults.imBotId,
    botUserId: "",
    chatId: "",
    contactName: record.userName || outputDefaults.customerName,
    contactType: 1,
    coworker: false,
    customerExternalUserId: record.cpUserId,
    externalUserId: record.cpUserId,
    groupId: outputDefaults.groupId,
    imBotId: outputDefaults.imBotId,
    imContactId: record.imContactId,
    imRoomId: outputDefaults.imRoomId,
    self: false,
    messageId: `case-tools-latest-${Date.now()}-${index + 1}`,
    messageType: 7,
    orgId: "",
    payload: {
      text: record.content
    },
    roomTopic: "",
    roomWecomChatId: outputDefaults.groupId,
    sendBy: record.imContactId,
    source: 0,
    sourceDesc: "PHONE_PUSH",
    token: "",
    groupChat: true,
    sourceType: null,
    taskCode: "",
    taskChatId: "",
    createdAt: new Date().toISOString(),
    modelTel: "",
    receiveCardStatus: ""
  };
}

function chatRecordTypeDesc(type) {
  if (type === 1) {
    return "AGENT";
  }
  if (type === 2) {
    return "STAFF";
  }
  return "USER";
}

function cleanId(value) {
  return String(value || "").replace(/[,，]\s*$/, "").trim();
}

function valueByHeader(item, names) {
  for (const name of names) {
    const index = item.headers.findIndex((header) => header === name);
    if (index >= 0) {
      return item.row.values[index] || "";
    }
  }
  return "";
}

function setRowSelected(key, match, selected) {
  if (!match) {
    return;
  }
  applyRowSelection(match, selected);
  renderSearchResults();
  renderTable();
  renderSelection();
}

function applyRowSelection(match, selected) {
  const key = rowKey(match.sheetName, match.row.rowNumber);
  if (selected) {
    state.selected.set(key, {
      sheetName: match.sheetName,
      headers: match.sheet.headers,
      row: match.row
    });
  } else {
    state.selected.delete(key);
  }
}

function updateTableRowSelection(tableRow, selected) {
  tableRow.classList.toggle("selected-row", selected);
}

function matchFromTableRow(tableRow) {
  const rowNumber = Number(tableRow.dataset.rowNumber);
  const row = state.visibleRows.find((candidate) => candidate.rowNumber === rowNumber);
  return row ? { sheetName: state.activeSheet.name, sheet: state.activeSheet, row } : null;
}

function focusRow(sheetName, rowNumber) {
  const sheet = state.workbook.sheets.find((candidate) => candidate.name === sheetName);
  if (!sheet) {
    return;
  }
  state.activeSheet = sheet;
  state.visibleRows = state.activeSheet.rows;
  els.activeSheetTitle.textContent = state.activeSheet.name;
  els.activeSheetMeta.textContent = state.query
    ? `${state.activeSheet.rowCount} 行，搜索命中 ${state.visibleMatches.length} 行`
    : `${state.activeSheet.rowCount} 行，当前显示全部行`;
  renderSheetTabs();
  const key = rowKey(sheetName, rowNumber);
  state.highlightedKey = key;
  renderSearchResults();
  renderTable();
  requestAnimationFrame(() => {
    const row = document.querySelector(`#${CSS.escape(domRowId(rowNumber))}`);
    row?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  });
}

function bestPreview(headers, row) {
  const preferredNames = [
    "消息内容(正式发送的)",
    "消息内容",
    "AI生成的原始回复",
    "AI处理备注",
    "“人工选择修改或忽略”的原因",
    "不符合预期的原因",
    "采纳结果修正版@王思",
    "agent回复“是否符合预期”",
    "群名"
  ];

  for (const name of preferredNames) {
    const index = headers.findIndex((header) => header === name);
    const value = index >= 0 ? row.values[index] : "";
    if (value) {
      return truncate(value, 140);
    }
  }
  return truncate(row.values.find(Boolean) || "", 140);
}

function rowKey(sheetName, rowNumber) {
  return `${sheetName}::${rowNumber}`;
}

function domRowId(rowNumber) {
  return `row-${rowNumber}`;
}

function normalizeText(value) {
  return String(value || "").toLowerCase().trim();
}

function truncate(value, length) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length)}...` : text;
}

function highlight(value, query) {
  const text = escapeHtml(String(value || ""));
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    return text;
  }
  const escapedQuery = escapeRegex(escapeHtml(cleanQuery));
  return text.replace(new RegExp(escapedQuery, "gi"), (match) => `<mark>${match}</mark>`);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function copyTextWithFeedback(button, text) {
  await navigator.clipboard.writeText(text);
  const originalText = button.textContent;
  button.textContent = "已复制";
  button.disabled = true;
  setTimeout(() => {
    button.textContent = originalText;
    button.disabled = false;
  }, 1200);
}
