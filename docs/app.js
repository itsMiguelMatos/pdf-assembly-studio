import {detectFormat, imageToPdf, docxToPdf} from "./import-engine.js?v=3";

    let pdfjsLib;
    const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/";
    async function loadEngine() {
      if (!window.PDFLib) throw new Error("Biblioteca de exportação indisponível. Recarregue a página com internet.");
      if (!pdfjsLib) {
        pdfjsLib = await import(PDFJS_BASE + "legacy/build/pdf.min.mjs");
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "legacy/build/pdf.worker.min.mjs";
      }
      return pdfjsLib;
    }
    const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
    let busy = false;
    let sessionEpoch = 0;
    let activeLoadingTask = null;
    const downloadUrls = new Set();
    function setBusy(value) { busy = value; renderHeaderStats(); }


    function createPaperclipButton(docId, docName) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "paperclip-trigger";
      btn.title = `Abrir ${docName} para selecionar páginas`;
      btn.setAttribute("aria-label", `Abrir ${docName} para selecionar páginas`);
      btn.innerHTML = `
        <svg class="paperclip-svg" viewBox="0 0 22 44" fill="none" aria-hidden="true">
          <path d="M5 1V31C5 35.9706 9.02944 40 14 40C18.9706 40 21 35.9706 21 31V9C21 4.58172 17.866 2 14 2C10.134 2 8 4.58172 8 9V28C8 30.7614 10.2386 33 13 33C15.7614 33 17 30.7614 17 28V11"
            stroke="#7A705E" stroke-width="2.2" stroke-linecap="round"/>
        </svg>
      `;
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDocumentTab(docId);
      });
      return btn;
    }

    const state = {
      docs: [],
      sequence: [],
      selectedUids: new Set(),
      primarySelectedUid: null,
      activeTab: "sequence",
      docSelectedPages: new Set(),
      inspectedDocPageKey: null,
      drag: null
    };

    let toastTimer = null;

    function showToast(message) {
      const toastEl = document.getElementById("folioToast");
      toastEl.textContent = message;
      toastEl.classList.add("visible");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove("visible");
      }, 2500);
    }

    function createUid() {
      return "pg_" + Math.random().toString(36).slice(2, 10);
    }

    function getDocById(docId) {
      return state.docs.find((d) => d.id === docId);
    }

    function openDocumentTab(docId) {
      const doc = getDocById(docId);
      if (!doc) return;
      state.activeTab = docId;
      state.docSelectedPages.clear();
      if (doc.pages.length > 0) {
        state.inspectedDocPageKey = `${doc.id}:${doc.pages[0].pageIndex}`;
      }
      renderAll();
      showToast(`Abrindo ${doc.name} — selecione as páginas para separar.`);
    }



    function renderMockThumbnail(item) {
      if (item.thumbUrl) return `<img draggable="false" src="${escapeHtml(item.thumbUrl)}" alt="${escapeHtml(item.docName)} — página ${item.pageIndex + 1}" />`;
      return `<div class="empty-note" style="padding:12px;text-align:center">Prévia indisponível<br>Página ${item.pageIndex + 1}</div>`;
    }

    function renderTabs() {
      const tabsEl = document.getElementById("docTabs");
      const isSeq = state.activeTab === "sequence";

      let html = `
        <button type="button" class="doc-tab ${isSeq ? "active" : ""}" data-tab="sequence">
          Sequência final
          <span class="tab-badge">${state.sequence.length}</span>
        </button>
      `;

      for (const doc of state.docs) {
        const active = state.activeTab === doc.id ? "active" : "";
        html += `
          <button type="button" class="doc-tab ${active}" data-tab="${doc.id}">
            ${escapeHtml(doc.name)}
            <span class="tab-badge">${doc.pages.length}</span>
          </button>
        `;
      }

      tabsEl.innerHTML = html;

      tabsEl.querySelectorAll(".doc-tab").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tab = btn.dataset.tab;
          if (tab === "sequence") {
            state.activeTab = "sequence";
            renderAll();
          } else {
            openDocumentTab(tab);
          }
        });
      });
    }

    function renderHeaderStats() {
      const count = state.sequence.length;
      document.getElementById("pageCounter").textContent = count === 1 ? "1 página" : `${count} páginas`;
      document.getElementById("savePdfBtn").disabled = busy || !count;
      document.getElementById("extractBtn").disabled = busy || !(state.activeTab === "sequence" ? state.selectedUids.size : state.docSelectedPages.size);
    }

    function renderMatHeader() {
      const groupEl = document.getElementById("matTitleGroup");
      const actionsEl = document.getElementById("matActions");
      actionsEl.innerHTML = "";

      if (state.activeTab === "sequence") {
        groupEl.innerHTML = `
          <span class="mat-kicker">SEQUÊNCIA FINAL</span>
          <span class="mat-sep">•</span>
          <span class="mat-hint">arraste para reordenar ou clique no clipe para abrir o arquivo</span>
          <span class="mat-pointer" aria-hidden="true">☞</span>
        `;
        const selCount = state.selectedUids.size;
        if (state.sequence.length) {
          const all = document.createElement("button"); all.type="button"; all.className="btn-secondary-folio"; all.textContent="Selecionar todas";
          all.onclick=()=>{state.selectedUids=new Set(state.sequence.map(p=>p.uid)); state.primarySelectedUid=state.sequence[0].uid;renderAll();}; actionsEl.appendChild(all);
          const clear = document.createElement("button"); clear.type="button"; clear.className="btn-secondary-folio"; clear.textContent="Limpar seleção";
          clear.onclick=()=>{state.selectedUids.clear();state.primarySelectedUid=null;renderAll();}; actionsEl.appendChild(clear);
        }
        if (selCount > 1) {
          const status = document.createElement("span");
          status.className = "mat-status";
          status.textContent = `${selCount} páginas selecionadas`;
          actionsEl.appendChild(status);
        }
      } else {
        const doc = getDocById(state.activeTab);
        const name = doc ? doc.name.toUpperCase() : "DOCUMENTO";
        groupEl.innerHTML = `
          <span class="mat-kicker">ARQUIVO: ${escapeHtml(name)}</span>
          <span class="mat-sep">•</span>
          <span class="mat-hint">clique nas páginas que deseja separar</span>
        `;

        const selectAllBtn = document.createElement("button");
        selectAllBtn.type = "button";
        selectAllBtn.className = "btn-secondary-folio";
        selectAllBtn.textContent = "Selecionar todas";
        selectAllBtn.addEventListener("click", () => {
          if (!doc) return;
          doc.pages.forEach((p) => state.docSelectedPages.add(`${doc.id}:${p.pageIndex}`));
          renderAll();
        });

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "btn-secondary-folio";
        clearBtn.textContent = "Limpar";
        clearBtn.addEventListener("click", () => {
          state.docSelectedPages.clear();
          renderAll();
        });

        const selectedCount = state.docSelectedPages.size;
        const separateBtn = document.createElement("button");
        separateBtn.type = "button";
        separateBtn.className = "btn-primary-folio";
        separateBtn.disabled = selectedCount === 0;
        separateBtn.textContent =
          selectedCount === 1
            ? "Separar 1 página para a sequência"
            : `Separar ${selectedCount} páginas para a sequência`;
        separateBtn.addEventListener("click", () => {
          if (doc) separateSelectedPagesFromDoc(doc);
        });

        actionsEl.appendChild(selectAllBtn);
        actionsEl.appendChild(clearBtn);
        actionsEl.appendChild(separateBtn);
      }
    }

    function createToolbarElement(uid) {
      const bar = document.createElement("div");
      bar.className = "floating-toolbar";
      bar.innerHTML = `
        <button type="button" class="toolbar-btn" data-action="rotate" title="Girar 90°">↻ Girar</button>
        <span class="toolbar-divider"></span>
        <button type="button" class="toolbar-btn" data-action="duplicate" title="Duplicar página">⧉ Duplicar</button>
        <span class="toolbar-divider"></span>
        <button type="button" class="toolbar-btn danger" data-action="remove" title="Remover página">🗑 Remover</button>
      `;

      for (const [delta,label] of [[-1,"←"],[1,"→"]]) {const b=document.createElement("button");b.type="button";b.className="toolbar-btn";b.textContent=label;b.title=delta<0?"Mover para trás":"Mover para frente";b.setAttribute("aria-label",b.title);b.onclick=e=>{e.stopPropagation();movePage(uid,delta);};bar.appendChild(b);}
      bar.addEventListener("pointerdown", (e) => e.stopPropagation());

      bar.querySelectorAll(".toolbar-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const action = btn.dataset.action;
          if (action === "rotate") rotatePage(uid);
          if (action === "duplicate") duplicatePage(uid);
          if (action === "remove") removePage(uid);
        });
      });

      return bar;
    }

    function startInlineNameEdit(nameRowEl, currentName, onCommit) {
      const input = document.createElement("input");
      input.type = "text";
      input.className = "card-name-input";
      input.value = currentName;

      let finished = false;
      const commit = () => {
        if (finished) return;
        finished = true;
        const trimmed = input.value.trim();
        onCommit(trimmed || currentName);
      };

      input.addEventListener("pointerdown", (e) => e.stopPropagation());
      input.addEventListener("click", (e) => e.stopPropagation());
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") {
          finished = true;
          renderAll();
        }
      });
      input.addEventListener("blur", commit);

      nameRowEl.innerHTML = "";
      nameRowEl.appendChild(input);
      input.focus();
      input.select();
    }

    function displayLabel(item){return item.customName||item.title;}
    function movePage(uid, delta){const i=state.sequence.findIndex(p=>p.uid===uid);const j=i+delta;if(i<0||j<0||j>=state.sequence.length)return;const [p]=state.sequence.splice(i,1);state.sequence.splice(j,0,p);renderAll();}
    function renderSequenceGrid() {
      const grid = document.getElementById("pagesGrid");
      grid.innerHTML = "";

      if(!state.sequence.length){const note=document.createElement("p");note.className="empty-note";note.textContent="Adicione PDFs, DOCX ou imagens para começar. Você pode arrastar os arquivos para esta bancada.";grid.appendChild(note);}
      state.sequence.forEach((item, index) => {
        const card = document.createElement("article");
        const isSelected = state.selectedUids.has(item.uid);
        const isPrimary = state.primarySelectedUid === item.uid;
        card.className = `page-card${isSelected ? " selected" : ""}`;
        card.dataset.uid = item.uid;
        card.tabIndex=0; card.setAttribute("aria-label", `Página ${index+1}: ${displayLabel(item)}`);
        card.addEventListener("keydown", e=>{if(e.target!==card)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();selectPage(item.uid,e.ctrlKey||e.metaKey||e.shiftKey);renderAll();}if(e.altKey && ["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();movePage(item.uid,e.key==="ArrowLeft"?-1:1);}});
        card.dataset.index = String(index);

        const srcDoc = getDocById(item.docId);
        const totalDocPages = srcDoc ? srcDoc.pages.length : 1;
        const seqLabel = String(index + 1).padStart(2, "0");
        const origPageNum = item.pageIndex + 1;
        const displayName = item.customName || item.title;

        card.innerHTML = `
          <span class="kraft-tape left"></span>
          <span class="kraft-tape right"></span>
          <div class="card-header">
            <span class="grip-dots" title="Arraste para mover">⋮⋮</span>
            <span class="card-index">${seqLabel} / Pág. ${origPageNum}/${totalDocPages}</span>
          </div>
          <div class="card-name-row">
            <div class="card-name-label" title="Clique para renomear esta página">${escapeHtml(displayName)}</div>
          </div>
          <div class="card-thumb-frame">
            <div class="card-thumb-inner" style="transform: rotate(${item.rotation}deg) scale(${item.rotation%180?0.72:1})">
              ${renderMockThumbnail(item)}
            </div>
          </div>
          <div class="card-footer" title="${escapeHtml(item.docName)}">${escapeHtml(item.docName)}</div>
        `;

        card.appendChild(createPaperclipButton(item.docId, item.docName));

        const nameRow = card.querySelector(".card-name-row");
        const nameLabel = card.querySelector(".card-name-label");
        nameLabel.addEventListener("pointerdown", (e) => e.stopPropagation());
        nameLabel.addEventListener("click", (e) => {
          e.stopPropagation();
          startInlineNameEdit(nameRow, displayName, (newVal) => {
            item.customName = newVal;
            renderAll();
          });
        });

        if (isPrimary) {
          card.appendChild(createToolbarElement(item.uid));
        }

        card.addEventListener("pointerdown", (e) => {if(e.pointerType === "touch" && !e.target.closest(".grip-dots"))return;handleCardPointerDown(e,item.uid,index,card);});
        card.addEventListener("click", e=>{if(e.pointerType==="touch" && !e.target.closest("button,.card-name-label,.grip-dots")){selectPage(item.uid,false);renderAll();}});
        grid.appendChild(card);
      });

      appendAddPdfTile(grid);
    }

    function renderDocumentTabGrid() {
      const grid = document.getElementById("pagesGrid");
      grid.innerHTML = "";

      const doc = getDocById(state.activeTab);
      if (!doc) return;

      const totalPages = doc.pages.length;

      doc.pages.forEach((page, idx) => {
        const key = `${doc.id}:${page.pageIndex}`;
        const isChecked = state.docSelectedPages.has(key);
        const inSequenceCount = state.sequence.filter(
          (s) => s.docId === doc.id && s.pageIndex === page.pageIndex
        ).length;

        const card = document.createElement("article");
        card.className = `page-card${isChecked ? " selected doc-checked" : ""}`;
        card.style.cursor = "pointer";card.tabIndex=0;
        card.addEventListener("keydown",e=>{if(e.target===card&&(e.key==="Enter"||e.key===" ")){e.preventDefault();card.click();}});

        const numLabel = String(idx + 1).padStart(2, "0");
        const displayName = page.customName || page.title;
        const previewItem = {
          docId: doc.id,
          docName: doc.name,
          pageIndex: page.pageIndex,
          customName: displayName,
          title: page.title,
          subtitle: page.subtitle,
          thumbUrl: page.thumbUrl
        };

        card.innerHTML = `
          <span class="doc-select-badge" aria-hidden="true">✓</span>
          <div class="card-header" style="padding-left: 24px;">
            <span class="card-index">${numLabel} / Pág. ${idx + 1}/${totalPages}</span>
          </div>
          <div class="card-name-row">
            <div class="card-name-label" title="Clique para renomear esta página">${escapeHtml(displayName)}</div>
          </div>
          <div class="card-thumb-frame">
            <div class="card-thumb-inner">
              ${renderMockThumbnail(previewItem)}
            </div>
          </div>
          <div class="card-footer">${inSequenceCount > 0 ? `Na sequência (${inSequenceCount}×)` : "Fora da sequência"}</div>
          <button type="button" class="pull-action-btn">+ Separar esta</button>
        `;

        const nameRow = card.querySelector(".card-name-row");
        const nameLabel = card.querySelector(".card-name-label");
        nameLabel.addEventListener("click", (e) => {
          e.stopPropagation();
          startInlineNameEdit(nameRow, displayName, (newVal) => {
            page.customName = newVal;
            renderAll();
          });
        });

        card.addEventListener("click", () => {
          if (state.docSelectedPages.has(key)) {
            state.docSelectedPages.delete(key);
          } else {
            state.docSelectedPages.add(key);
          }
          state.inspectedDocPageKey = key;
          renderAll();
        });

        card.querySelector(".pull-action-btn").addEventListener("click", (e) => {
          e.stopPropagation();
          pullPagesToSequence(doc, [page]);
        });

        grid.appendChild(card);
      });

      appendAddPdfTile(grid);
    }

    function appendAddPdfTile(grid) {
      const addTile = document.createElement("button");
      addTile.type = "button";
      addTile.className = "add-pdf-tile";
      addTile.innerHTML = `<span>+ Adicionar arquivos</span><small>PDF · DOCX · JPG · PNG</small>`;
      addTile.disabled=busy;
      addTile.addEventListener("click", () => {
        document.getElementById("pdfFileInput").click();
      });

      addTile.addEventListener("dragover", (e) => {
        e.preventDefault();
        addTile.classList.add("file-hover");
      });

      addTile.addEventListener("dragleave", () => {
        addTile.classList.remove("file-hover");
      });

      addTile.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        addTile.classList.remove("file-hover");
        if (e.dataTransfer && e.dataTransfer.files.length) {
          handleFilesUpload(e.dataTransfer.files);
        }
      });

      grid.appendChild(addTile);
    }

    function selectPage(uid, additive = false) {
      if (additive) {
        if (state.selectedUids.has(uid) && state.selectedUids.size > 1) {
          state.selectedUids.delete(uid);
          if (state.primarySelectedUid === uid) {
            state.primarySelectedUid = Array.from(state.selectedUids)[0];
          }
        } else {
          state.selectedUids.add(uid);
          state.primarySelectedUid = uid;
        }
      } else {
        state.selectedUids.clear();
        state.selectedUids.add(uid);
        state.primarySelectedUid = uid;
      }
    }

    function rotatePage(uid) {
      const item = state.sequence.find((p) => p.uid === uid);
      if (!item) return;
      item.rotation = (item.rotation + 90) % 360;
      renderAll();
    }

    function duplicatePage(uid) {
      const idx = state.sequence.findIndex((p) => p.uid === uid);
      if (idx === -1) return;
      const original = state.sequence[idx];
      const copy = { ...original, uid: createUid() };
      state.sequence.splice(idx + 1, 0, copy);
      selectPage(copy.uid, false);
      renderAll();
      showToast("Página duplicada na sequência.");
    }

    function removePage(uid) {
      const idx = state.sequence.findIndex((p) => p.uid === uid);
      if (idx === -1) return;
      state.sequence.splice(idx, 1);
      state.selectedUids.delete(uid);

      if (state.sequence.length > 0) {
        const nextIdx = Math.min(idx, state.sequence.length - 1);
        const nextUid = state.sequence[nextIdx].uid;
        selectPage(nextUid, false);
      } else {
        state.primarySelectedUid = null;
      }

      renderAll();
      showToast("Página removida da sequência.");
    }

    function separateSelectedPagesFromDoc(doc) {
      const chosenPages = doc.pages.filter((p) =>
        state.docSelectedPages.has(`${doc.id}:${p.pageIndex}`)
      );
      if (!chosenPages.length) return;
      pullPagesToSequence(doc, chosenPages);
    }

    function pullPagesToSequence(doc, pagesList) {
      const createdUids = [];
      for (const page of pagesList) {
        const newItem = {
          uid: createUid(),
          docId: doc.id,
          docName: doc.name,
          pageIndex: page.pageIndex,
          rotation: 0,
          customName: page.customName || page.title,
          title: page.title,
          subtitle: page.subtitle,
          thumbUrl: page.thumbUrl
        };
        state.sequence.push(newItem);
        createdUids.push(newItem.uid);
      }

      state.docSelectedPages.clear();
      state.activeTab = "sequence";
      state.selectedUids.clear();
      createdUids.forEach((uid) => state.selectedUids.add(uid));
      state.primarySelectedUid = createdUids[createdUids.length - 1];
      renderAll();

      const label =
        createdUids.length === 1
          ? "1 página separada — arraste para posicionar na grade."
          : `${createdUids.length} páginas separadas — arraste para posicionar na grade.`;
      showToast(label);
    }

    function renderInspector() {
      const nameInputEl = document.getElementById("metaNameInput");

      if (state.activeTab !== "sequence") {
        const doc = getDocById(state.activeTab);
        if (doc && doc.pages.length > 0) {
          let targetPage = doc.pages[0];
          if (state.inspectedDocPageKey) {
            const [, idxStr] = state.inspectedDocPageKey.split(":");
            const found = doc.pages.find((p) => p.pageIndex === Number(idxStr));
            if (found) targetPage = found;
          }
          const previewItem = {
            docId: doc.id,
            docName: doc.name,
            pageIndex: targetPage.pageIndex,
            title: targetPage.title,
            subtitle: targetPage.subtitle,
            thumbUrl: targetPage.thumbUrl
          };
          updateInspectorCustom(
            doc.name,
            targetPage.pageIndex + 1,
            doc.pages.length,
            0,
            targetPage.customName || targetPage.title,
            previewItem,
            (newVal) => {
              targetPage.customName = newVal;
              renderAll();
            }
          );
          return;
        }
      }

      const current = state.sequence.find((p) => p.uid === state.primarySelectedUid);
      if (!current) {
        document.getElementById("inspectorPreview").innerHTML = "";
        document.getElementById("metaFile").textContent = "—";
        document.getElementById("metaOrigin").textContent = "—";
        nameInputEl.value = "";
        nameInputEl.disabled = true;
        return;
      }

      const srcDoc = getDocById(current.docId);
      const totalPages = srcDoc ? srcDoc.pages.length : 1;

      updateInspectorCustom(
        current.docName,
        current.pageIndex + 1,
        totalPages,
        current.rotation,
        current.customName || current.title,
        current,
        (newVal) => {
          current.customName = newVal;
          renderAll();
        }
      );
    }

    function updateInspectorCustom(fileName, pageNumber, totalPages, rotation, pageName, item, onNameChange) {
      const previewEl = document.getElementById("inspectorPreview");
      previewEl.innerHTML = `
        <div class="card-thumb-inner" style="transform: rotate(${rotation}deg) scale(${rotation%180?0.72:1})">
          ${renderMockThumbnail(item)}
        </div>
      `;
      document.getElementById("metaFile").textContent = fileName;
      document.getElementById("metaOrigin").textContent = `Pág. ${pageNumber}/${totalPages} • ${rotation}°`;

      const nameInputEl = document.getElementById("metaNameInput");
      nameInputEl.disabled = false;
      nameInputEl.value = pageName;
      nameInputEl.onchange = () => {
        const trimmed = nameInputEl.value.trim();
        if (trimmed && onNameChange) {
          onNameChange(trimmed);
        }
      };
    }

    function handleCardPointerDown(e, uid, index, cardEl) {
      if (e.button !== 0) return;

      const isMultiKey = e.ctrlKey || e.metaKey || e.shiftKey;
      selectPage(uid, isMultiKey);

      const startX = e.clientX;
      const startY = e.clientY;
      const rect = cardEl.getBoundingClientRect();

      state.drag = {
        uid,
        fromIndex: index,
        targetIndex: index,
        startX,
        startY,
        offsetX: startX - rect.left,
        offsetY: startY - rect.top,
        width: rect.width,
        started: false,
        ghostEl: null,
        placeholderEl: null,
        sourceEl: cardEl
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
    }

    function handlePointerMove(e) {
      const d = state.drag;
      if (!d) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (!d.started) {
        if (Math.hypot(dx, dy) < 6) return;
        d.started = true;

        const ghost = d.sourceEl.cloneNode(true);
        ghost.classList.remove("selected");
        ghost.classList.add("floating-drag-ghost");
        ghost.style.width = `${d.width}px`;
        document.body.appendChild(ghost);
        d.ghostEl = ghost;

        const placeholder = document.createElement("div");
        placeholder.className = "drop-slot-placeholder";
        placeholder.textContent = "+ Soltar aqui";
        d.placeholderEl = placeholder;

        d.sourceEl.classList.add("drag-source");
        d.sourceEl.parentNode.insertBefore(placeholder, d.sourceEl);
        d.sourceEl.style.display = "none";
      }

      d.ghostEl.style.left = `${e.clientX - d.offsetX}px`;
      d.ghostEl.style.top = `${e.clientY - d.offsetY}px`;

      const grid = document.getElementById("pagesGrid");
      const cards = Array.from(grid.querySelectorAll(".page-card")).filter((el) => el !== d.sourceEl);
      const addTile = grid.querySelector(".add-pdf-tile");

      let insertBeforeEl = addTile;
      let newIndex = cards.length;

      for (let i = 0; i < cards.length; i++) {
        const r = cards[i].getBoundingClientRect();
        if (e.clientY < r.top - 8) {
          insertBeforeEl = cards[i];
          newIndex = i;
          break;
        }
        if (e.clientY <= r.bottom + 8 && e.clientX < r.left + r.width / 2) {
          insertBeforeEl = cards[i];
          newIndex = i;
          break;
        }
      }

      d.targetIndex = newIndex;
      if (insertBeforeEl && d.placeholderEl.nextSibling !== insertBeforeEl) {
        grid.insertBefore(d.placeholderEl, insertBeforeEl);
      }
    }

    function handlePointerCancel(){const d=state.drag;if(d){d.ghostEl?.remove();d.placeholderEl?.remove();}state.drag=null;window.removeEventListener("pointermove",handlePointerMove);window.removeEventListener("pointerup",handlePointerUp);window.removeEventListener("pointercancel",handlePointerCancel);renderAll();}
    function handlePointerUp() {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);

      const d = state.drag;
      state.drag = null;
      if (!d) return;

      if (d.started) {
        if (d.ghostEl) d.ghostEl.remove();
        if (d.placeholderEl) d.placeholderEl.remove();

        const [moved] = state.sequence.splice(d.fromIndex, 1);
        state.sequence.splice(d.targetIndex, 0, moved);
        selectPage(moved.uid, false);
      }

      renderAll();
    }

    function pdfOptions(bytes){
      return {data:bytes.slice(),isEvalSupported:false,enableXfa:false,cMapUrl:PDFJS_BASE+"cmaps/",cMapPacked:true,standardFontDataUrl:PDFJS_BASE+"standard_fonts/",wasmUrl:PDFJS_BASE+"wasm/"};
    }
    async function renderPdfPage(pdf,index,maxSide){
      let page,canvas;
      try{
        page=await pdf.getPage(index);
        const natural=page.getViewport({scale:1});
        const viewport=page.getViewport({scale:Math.min(2,maxSide/Math.max(natural.width,natural.height))});
        canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
        const ctx=canvas.getContext("2d",{alpha:false});
        if(!ctx)throw Error("Prévia indisponível.");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
        await page.render({canvas,canvasContext:ctx,viewport,background:"#ffffff"}).promise;
        return {url:canvas.toDataURL("image/jpeg",.92),width:natural.width,height:natural.height};
      }finally{page?.cleanup();if(canvas)canvas.width=canvas.height=0;}
    }
    async function handleFilesUpload(fileList) {
      if(busy){showToast("Aguarde a operação atual terminar.");return;}
      const files=Array.from(fileList);
      if(!files.length)return;
      const epoch=sessionEpoch;
      setBusy(true);renderAll();
      let added=0,previewErrors=0;const errors=[],notices=[];
      let engine=null;
      try{
        if(!window.PDFLib)throw Error("Biblioteca de exportação indisponível. Recarregue a página com internet.");
        // Rendering is optional; valid PDFs remain usable if the viewer fails.
        try{engine=await loadEngine();}catch{}
        for(const file of files){
          if(epoch!==sessionEpoch)return;
          let bytes,pdf,task,source,retained=false;
          try{
            if(file.size===0)throw Error("Arquivo vazio.");
            if(file.size>100*1024*1024)throw Error("Arquivo excede 100 MB.");
            bytes=new Uint8Array(await file.arrayBuffer());
            if(epoch!==sessionEpoch)return;
            const format=detectFormat(bytes);
            if(format.kind==="zip"){
              const converted=await docxToPdf(bytes);
              bytes.fill(0);bytes=converted.bytes;
              notices.push(file.name+": "+converted.notice);
            }else if(format.kind==="png"||format.kind==="jpg"){
              const converted=await imageToPdf(bytes,format.kind);
              bytes.fill(0);bytes=converted;
            }else if(format.kind==="ole"){
              throw Error("Formato Word antigo (.doc). Salve como DOCX ou PDF antes de importar.");
            }else if(format.kind!=="pdf"&&!/\.pdf$/i.test(file.name)&&file.type!=="application/pdf"){
              throw Error("Formato não reconhecido. Use PDF, DOCX, JPG ou PNG.");
            }
            if(epoch!==sessionEpoch)return;
            try{source=await window.PDFLib.PDFDocument.load(bytes);}
            catch{
              // A PDF can include a stray prefix before the header. Only trim
              // when the original parser fails, since cross-reference offsets
              // may be relative to the original file.
              if(format.kind==="pdf"&&format.offset>0){
                const trimmed=bytes.slice(format.offset);
                try{source=await window.PDFLib.PDFDocument.load(trimmed);bytes.fill(0);bytes=trimmed;}catch{trimmed.fill(0);}
              }
            }
            if(epoch!==sessionEpoch)return;
            if(engine){
              try{
                task=engine.getDocument(pdfOptions(bytes));
                activeLoadingTask=task;
                task.onPassword=()=>{void task.destroy().catch(()=>{});};
                pdf=await task.promise;
              }catch{}
            }
            if(epoch!==sessionEpoch)return;
            if(!source&&!pdf)throw Error(format.kind==="unknown"?"O conteúdo não tem um cabeçalho PDF reconhecível. Confira se o arquivo original abre no leitor de PDF.":"Documento protegido, danificado ou incompatível.");
            const count=source?source.getPageCount():pdf.numPages;
            if(!count||count>1000||state.sequence.length+count>1500)throw Error("Limite de 1000 páginas por arquivo e 1500 na sequência.");
            let repaired=null;
            if(!source){
              if(!window.confirm("O PDF "+file.name+" não permite copiar as páginas originais. Converter as páginas em imagens para recuperar o documento? O texto não será pesquisável."))throw Error("Recuperação cancelada.");
              repaired=await window.PDFLib.PDFDocument.create();
            }
            const pages=[],docId="doc_"+createUid(),baseTitle=file.name.replace(/\.[^.]+$/,"");
            for(let i=1;i<=count;i++){
              if(epoch!==sessionEpoch)return;
              showToast(file.name+": página "+i+"/"+count);
              let thumbUrl=null;
              if(pdf&&i<=pdf.numPages){
                try{
                  const preview=await renderPdfPage(pdf,i,repaired?2200:800);
                  thumbUrl=preview.url;
                  if(repaired){
                    const image=await repaired.embedJpg(preview.url);
                    repaired.addPage([preview.width,preview.height]).drawImage(image,{x:0,y:0,width:preview.width,height:preview.height});
                  }
                }catch{if(repaired)throw Error("Não foi possível recuperar todas as páginas.");previewErrors++;}
              }else{previewErrors++;}
              pages.push({pageIndex:i-1,customName:baseTitle+" / Pág. "+i,title:file.name,subtitle:"Página "+i,thumbUrl});
            }
            if(repaired){
              const recovered=await repaired.save();
              bytes.fill(0);bytes=recovered;
              notices.push(file.name+": recuperado como imagens; sem texto pesquisável.");
            }
            if(epoch!==sessionEpoch)return;
            const doc={id:docId,name:file.name,bytes,pages};
            state.docs.push(doc);retained=true;
            for(const p of pages)state.sequence.push({...p,uid:createUid(),docId,docName:doc.name,rotation:0});
            added++;
          }catch(e){if(epoch!==sessionEpoch)return;errors.push(file.name+": "+(e.message||"Não foi possível ler o arquivo."));}
          finally{
            if(!retained)bytes?.fill(0);
            try{if(pdf)await pdf.destroy();else if(task)await task.destroy();}catch{}
            if(activeLoadingTask===task)activeLoadingTask=null;
          }
        }
      }catch(e){if(epoch===sessionEpoch)errors.push(e.message||"Motor indisponível.");}
      finally{if(epoch===sessionEpoch){state.activeTab="sequence";if(added&&state.sequence.length)selectPage(state.sequence.at(-1).uid,false);setBusy(false);renderAll();}}
      if(epoch!==sessionEpoch)return;
      showToast(added+" arquivo(s) adicionado(s)."+(previewErrors?" "+previewErrors+" página(s) sem prévia.":"")+(errors.length?" "+errors.length+" falha(s).":""));
      if(errors.length||notices.length)window.alert([errors.length?"Não foi possível importar:\n"+errors.join("\n"):"",notices.length?"Conversões:\n"+notices.join("\n"):""].filter(Boolean).join("\n\n"));
    }
    async function buildExportPdf(items, epoch) {
      if(!window.PDFLib)throw new Error("Motor PDF indisponível. Recarregue a página.");
      const {PDFDocument,degrees}=window.PDFLib;const outPdf=await PDFDocument.create();const loadedCache=new Map();
      for(const item of items){if(epoch!==sessionEpoch)throw new Error("Sessão encerrada.");const doc=getDocById(item.docId);if(!doc?.bytes)throw new Error("Documento original indisponível.");let src=loadedCache.get(doc.id);if(!src){src=await PDFDocument.load(doc.bytes);loadedCache.set(doc.id,src);}const [page]=await outPdf.copyPages(src,[item.pageIndex]);page.setRotation(degrees((page.getRotation().angle+item.rotation)%360));outPdf.addPage(page);}
      outPdf.setCreator("Folio — Oficina de Documentos");return outPdf.save();
    }
    function getExtractItems(){if(state.activeTab==="sequence")return state.sequence.filter(p=>state.selectedUids.has(p.uid));const doc=getDocById(state.activeTab);return doc?doc.pages.filter(p=>state.docSelectedPages.has(`${doc.id}:${p.pageIndex}`)).map(p=>({...p,docId:doc.id,docName:doc.name,rotation:0})):[];}
    async function exportItems(items,filename){if(busy||!items.length)return;const epoch=sessionEpoch;setBusy(true);try{const bytes=await buildExportPdf(items,epoch);if(epoch!==sessionEpoch){bytes.fill(0);return;}downloadBytes(bytes,filename);showToast("PDF pronto para baixar.");}catch{if(epoch===sessionEpoch)showToast("Não foi possível exportar este PDF.");}finally{if(epoch===sessionEpoch)setBusy(false);}}


    function downloadBytes(bytes, filename) {
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      downloadUrls.add(url);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>{URL.revokeObjectURL(url);downloadUrls.delete(url);},60000);
    }

    function renderAll() {
      renderTabs();
      renderHeaderStats();
      renderMatHeader();
      if (state.activeTab === "sequence") {
        renderSequenceGrid();
      } else {
        renderDocumentTabGrid();
      }
      renderInspector();
    }

    // The workspace is intentionally ephemeral. Do not persist files or page state.
    function clearSession() {
      sessionEpoch++;
      const task=activeLoadingTask;
      activeLoadingTask=null;
      if(task)void task.destroy().catch(()=>{});
      for(const doc of state.docs){doc.bytes?.fill(0);doc.pages.length=0;}
      state.docs.length=0;
      state.sequence.length=0;
      state.selectedUids.clear();
      state.docSelectedPages.clear();
      state.primarySelectedUid=null;
      state.inspectedDocPageKey=null;
      state.activeTab="sequence";
      handlePointerCancel();
      for(const url of downloadUrls)URL.revokeObjectURL(url);
      downloadUrls.clear();
      clearTimeout(toastTimer);
      const toast=document.getElementById("folioToast");
      toast.textContent="";
      toast.classList.remove("visible");
      document.getElementById("pdfFileInput").value="";
      setBusy(false);
      renderAll();
    }
    window.addEventListener("pagehide",clearSession);
    document.getElementById("clearSessionBtn").addEventListener("click",()=>{
      if(!state.docs.length&&!busy)return;
      if(window.confirm("Limpar a bancada e descartar todos os documentos desta sessão?"))clearSession();
    });

    document.getElementById("pdfFileInput").addEventListener("change", (e) => {
      handleFilesUpload(e.target.files);
      e.target.value = "";
    });

    document.getElementById("savePdfBtn").addEventListener("click",()=>exportItems(state.sequence.slice(),"folio-organizado.pdf"));
    document.getElementById("extractBtn").addEventListener("click",()=>exportItems(getExtractItems(),"folio-paginas-extraidas.pdf"));

    const draftingMatEl = document.getElementById("draftingMat");
    draftingMatEl.addEventListener("dragover", (e) => e.preventDefault());
    draftingMatEl.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files.length) {
        handleFilesUpload(e.dataTransfer.files);
      }
    });

    renderAll();
    window.addEventListener("dragover",e=>{if(e.dataTransfer?.types.includes("Files"))e.preventDefault();});
    window.addEventListener("drop",e=>{if(e.dataTransfer?.files.length){e.preventDefault();if(!e.target.closest("#draftingMat"))handleFilesUpload(e.dataTransfer.files);}});
