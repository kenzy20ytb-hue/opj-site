document.addEventListener("DOMContentLoaded", function () {
    const NUI_RESOURCE = typeof GetParentResourceName === "function" ? GetParentResourceName() : "cheops_verdier";
    const body = document.body;
    let hasInitialized = false;

    const tabNew = document.getElementById("tab-new");
    const tabHistory = document.getElementById("tab-history");
    const newView = document.getElementById("new-view");
    const historyView = document.getElementById("history-view");
    const backButton = document.getElementById("back");
    const closeButton = document.getElementById("close");
    const toast = document.getElementById("toast");

    const modePersonBtn = document.getElementById("mode-person");
    const modeVehicleBtn = document.getElementById("mode-vehicle");
    const modeAfdBtn = document.getElementById("mode-afd");
    const targetPerson = document.getElementById("target-person");
    const targetVehicle = document.getElementById("target-vehicle");

    const personSearch = document.getElementById("person-search");
    const personSuggestions = document.getElementById("person-suggestions");
    const personResult = document.getElementById("person-result");
    const personResultName = document.getElementById("person-result-name");
    const personResultDob = document.getElementById("person-result-dob");
    const personResultClear = document.getElementById("person-result-clear");

    const plateInput = document.getElementById("plate-input");
    const vehicleSuggestions = document.getElementById("vehicle-suggestions");
    const vehicleResult = document.getElementById("vehicle-result");
    const vehicleResultPlate = document.getElementById("vehicle-result-plate");
    const vehicleResultModel = document.getElementById("vehicle-result-model");
    const vehicleResultOwner = document.getElementById("vehicle-result-owner");
    const vehicleResultClear = document.getElementById("vehicle-result-clear");

    const communeInput = document.getElementById("commune-input");
    const communeSuggestions = document.getElementById("commune-suggestions");
    const dateInput = document.getElementById("date-input");
    const timeInput = document.getElementById("time-input");
    const refreshDatetimeBtn = document.getElementById("refresh-datetime");

    const infractionSearch = document.getElementById("infraction-search");
    const infractionList = document.getElementById("infraction-list");
    const cartList = document.getElementById("cart-list");
    const cartTotal = document.getElementById("cart-total");
    const validateBtn = document.getElementById("validate-btn");

    const filterAll = document.getElementById("filter-all");
    const filterPerson = document.getElementById("filter-person");
    const filterVehicle = document.getElementById("filter-vehicle");
    const filterAfd = document.getElementById("filter-afd");
    const statusFilterBtn = document.getElementById("status-filter-btn");
    const histSearchInput = document.getElementById("hist-search");
    const histList = document.getElementById("hist-list");

    let toastTimer = null;
    let canVerbalize = true;
    let mode = "person";
    let usingAfd = false;
    let referentiel = [];
    let afdReferentiel = [];
    let communes = [];
    let selectedCommune = "";
    let cart = [];
    let target = null; // { identifier, name, dob } (person) or { plate, model, ownerIdentifier, ownerName } (vehicle)
    let personSearchTimer = null;
    let plateSearchTimer = null;
    let histFilter = "all";
    let statusFilter = "all";
    let histSearch = "";
    // Historique : sans recherche, seuls les 4 derniers dossiers (selon les filtres) sont chargés ;
    // pour les autres, recherche par nom à partir de 5 lettres (même règle côté serveur).
    const HIST_MIN_SEARCH = 5;
    let histSearchTimer = null;
    let histLoadedQuery = null;
    let histRows = [];

    // Recherche sans tenir compte des accents ni des majuscules : "e", "é", "è", "ê"... sont égaux.
    function normalizeSearch(value) {
        return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    }

    function escapeHtml(value) {
        const div = document.createElement("div");
        div.textContent = String(value == null ? "" : value);
        return div.innerHTML;
    }

    function formatAmount(amount) {
        const n = Number(amount);
        return Number.isFinite(n) ? `${n}€` : escapeHtml(amount);
    }

    function post(callback, data) {
        return fetch(`https://${NUI_RESOURCE}/pve:${callback}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data || {})
        }).then(response => response.json()).catch(() => ({ success: false, message: "Le PVE ne répond pas." }));
    }

    function showToast(message, type) {
        if (!toast || !message) return;
        if (toastTimer !== null) window.clearTimeout(toastTimer);
        toast.textContent = String(message);
        toast.className = `toast visible ${type || ""}`;
        toastTimer = window.setTimeout(() => { toast.className = "toast"; toastTimer = null; }, 3200);
    }

    function pad2(n) { return String(n).padStart(2, "0"); }

    function nowParts() {
        const d = new Date();
        return {
            dateStr: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`,
            timeStr: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
        };
    }

    function dateTimeToMysql(dateStr, timeStr) {
        const dm = (dateStr || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (!dm) return null;
        const tm = (timeStr || "").trim().match(/^(\d{1,2}):(\d{1,2})$/);
        const hh = tm ? tm[1].padStart(2, "0") : "00";
        const mi = tm ? tm[2].padStart(2, "0") : "00";
        return `${dm[3]}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")} ${hh}:${mi}:00`;
    }

    function refreshDatetime() {
        const now = nowParts();
        dateInput.value = now.dateStr;
        timeInput.value = now.timeStr;
    }

    // ---------- Bascule Nouveau PV / Historique ----------
    function showNew() {
        if (!canVerbalize) { showHistory(); return; }
        newView.hidden = false;
        historyView.hidden = true;
        tabNew.classList.add("primary");
        tabHistory.classList.remove("primary");
    }

    function showHistory() {
        newView.hidden = true;
        historyView.hidden = false;
        tabNew.classList.remove("primary");
        tabHistory.classList.add("primary");
        loadHistory();
    }

    tabNew.addEventListener("click", showNew);
    tabHistory.addEventListener("click", showHistory);

    // ---------- Bascule Individu / Véhicule ----------
    function setMode(next) {
        // AFD ne s'applique jamais à un véhicule : le bouton AFD force le mode INDIVIDU pour la
        // cible, seul le référentiel d'infractions affiché change (usingAfd).
        usingAfd = next === "afd";
        mode = usingAfd ? "person" : next;
        modePersonBtn.classList.toggle("active", next === "person");
        modeVehicleBtn.classList.toggle("active", next === "vehicle");
        modeAfdBtn.classList.toggle("active", usingAfd);
        targetPerson.hidden = mode !== "person";
        targetVehicle.hidden = mode !== "vehicle";
        target = null;
        personResult.hidden = true;
        vehicleResult.hidden = true;
        personSearch.value = "";
        plateInput.value = "";
        personSuggestions.innerHTML = "";
        vehicleSuggestions.innerHTML = "";
        cart = [];
        renderCart();
        infractionSearch.value = "";
        renderInfractionList(filteredReferentiel());
        updateValidateState();
    }

    modePersonBtn.addEventListener("click", () => setMode("person"));
    modeVehicleBtn.addEventListener("click", () => setMode("vehicle"));
    modeAfdBtn.addEventListener("click", () => setMode("afd"));

    // ---------- Recherche du contrevenant (individu) ----------
    function renderPersonSuggestions(list) {
        if (!list.length) {
            personSuggestions.innerHTML = "";
            return;
        }
        personSuggestions.innerHTML = list.map((p, idx) => `
            <div class="pve-search-result" data-idx="${idx}">
                <div class="pve-search-result-name">${escapeHtml((p.lastname || "").toUpperCase())} ${escapeHtml(p.firstname || "")}</div>
                <div class="pve-search-result-meta">${escapeHtml(p.dateofbirth || "—")}</div>
            </div>
        `).join("");
        personSuggestions.querySelectorAll(".pve-search-result").forEach(el => {
            el.addEventListener("click", () => selectPerson(list[Number(el.getAttribute("data-idx"))]));
        });
    }

    function selectPerson(person) {
        target = {
            identifier: person.identifier,
            name: `${(person.lastname || "").toUpperCase()} ${person.firstname || ""}`.trim(),
            dob: person.dateofbirth || "—"
        };
        personResultName.textContent = target.name || "—";
        personResultDob.textContent = `Né(e) le ${target.dob}`;
        personResult.hidden = false;
        personSuggestions.innerHTML = "";
        personSearch.value = "";
        updateValidateState();
    }

    personSearch.addEventListener("input", () => {
        const query = personSearch.value.trim();
        window.clearTimeout(personSearchTimer);
        if (query.length < 2) { personSuggestions.innerHTML = ""; return; }
        personSearchTimer = window.setTimeout(async () => {
            const res = await post("searchCitizens", { query });
            if (personSearch.value.trim() !== query) return;
            renderPersonSuggestions((res && res.results) || []);
        }, 220);
    });

    personResultClear.addEventListener("click", () => {
        target = null;
        personResult.hidden = true;
        updateValidateState();
    });

    // ---------- Recherche du véhicule (plaque, en direct) ----------
    function renderVehicleSuggestions(list) {
        if (!list.length) {
            vehicleSuggestions.innerHTML = "";
            return;
        }
        vehicleSuggestions.innerHTML = list.map((v, idx) => `
            <div class="pve-search-result" data-idx="${idx}">
                <div class="pve-search-result-name">${escapeHtml(v.plate)}</div>
                <div class="pve-search-result-meta">${escapeHtml(v.model)} — ${escapeHtml(v.ownerName || "—")}</div>
            </div>
        `).join("");
        vehicleSuggestions.querySelectorAll(".pve-search-result").forEach(el => {
            el.addEventListener("click", () => selectVehicle(list[Number(el.getAttribute("data-idx"))]));
        });
    }

    function selectVehicle(vehicle) {
        target = {
            plate: vehicle.plate,
            model: vehicle.model,
            ownerIdentifier: vehicle.ownerIdentifier,
            ownerName: vehicle.ownerName || "—"
        };
        vehicleResultPlate.textContent = target.plate;
        vehicleResultModel.textContent = target.model;
        vehicleResultOwner.textContent = target.ownerName;
        vehicleResult.hidden = false;
        vehicleSuggestions.innerHTML = "";
        plateInput.value = "";
        updateValidateState();
    }

    plateInput.addEventListener("input", () => {
        const query = plateInput.value.trim();
        window.clearTimeout(plateSearchTimer);
        if (query.length < 2) { vehicleSuggestions.innerHTML = ""; return; }
        plateSearchTimer = window.setTimeout(async () => {
            const res = await post("searchVehicles", { query });
            if (plateInput.value.trim() !== query) return;
            renderVehicleSuggestions((res && res.vehicles) || []);
        }, 220);
    });

    vehicleResultClear.addEventListener("click", () => {
        target = null;
        vehicleResult.hidden = true;
        updateValidateState();
    });

    // ---------- Commune (recherche en direct) ----------
    function renderCommuneSuggestions(list) {
        if (!list.length) {
            communeSuggestions.innerHTML = `<div class="pve-search-result" style="cursor:default;"><div class="pve-search-result-meta">Aucune commune trouvée.</div></div>`;
            return;
        }
        communeSuggestions.innerHTML = list.map((c, idx) => `
            <div class="pve-search-result" data-idx="${idx}">
                <div class="pve-search-result-name">${escapeHtml(c)}</div>
            </div>
        `).join("");
        communeSuggestions.querySelectorAll(".pve-search-result[data-idx]").forEach(el => {
            el.addEventListener("click", () => selectCommune(list[Number(el.getAttribute("data-idx"))]));
        });
    }

    function selectCommune(commune) {
        selectedCommune = commune;
        communeInput.value = commune;
        communeSuggestions.innerHTML = "";
        updateValidateState();
    }

    function filteredCommunes() {
        const query = normalizeSearch(communeInput.value.trim());
        if (!query) return communes;
        return communes.filter(c => normalizeSearch(c).includes(query));
    }

    communeInput.addEventListener("focus", () => renderCommuneSuggestions(filteredCommunes()));
    communeInput.addEventListener("input", () => {
        selectedCommune = "";
        renderCommuneSuggestions(filteredCommunes());
        updateValidateState();
    });
    document.addEventListener("click", event => {
        if (!event.target.closest("#commune-input") && !event.target.closest("#commune-suggestions")) {
            communeSuggestions.innerHTML = "";
        }
    });

    // ---------- Date / heure ----------
    refreshDatetimeBtn.addEventListener("click", refreshDatetime);

    // ---------- Référentiel des infractions ----------
    function infractionSummaryAllowed(it) {
        return !cart.some(inf => inf.natinf === it.natinf);
    }

    // Sans recherche : les 5 premières infractions de l'onglet actif. À partir de 3 caractères :
    // jusqu'à 10 infractions correspondantes (code NATINF ou libellé).
    const INFRACTION_DEFAULT_COUNT = 5;
    const INFRACTION_SEARCH_COUNT = 10;
    const INFRACTION_MIN_SEARCH = 3;

    function renderInfractionList(list) {
        const searching = infractionSearch.value.trim().length >= INFRACTION_MIN_SEARCH;
        const hint = searching
            ? ""
            : `<div class="empty">Recherchez un code NATINF ou un libellé (3 caractères minimum) pour voir les autres infractions.</div>`;
        if (!list.length) {
            infractionList.innerHTML = `<div class="empty">Aucune infraction trouvée.</div>${hint}`;
            return;
        }
        infractionList.innerHTML = list.map((it, idx) => {
            const already = !infractionSummaryAllowed(it);
            return `
                <div class="pve-natinf-item${already ? " added" : ""}" data-idx="${idx}">
                    <span class="pve-natinf-amount">${formatAmount(it.amount)}</span>
                    <div class="pve-natinf-code">NATINF ${escapeHtml(it.natinf)}</div>
                    <div class="pve-natinf-label">${escapeHtml(it.label)}</div>
                </div>
            `;
        }).join("") + hint;
        infractionList.querySelectorAll(".pve-natinf-item:not(.added)").forEach(el => {
            el.addEventListener("click", () => addToCart(list[Number(el.getAttribute("data-idx"))]));
        });
    }

    function filteredReferentiel() {
        const query = normalizeSearch(infractionSearch.value.trim());
        // Sans recherche, on affiche uniquement le référentiel de l'onglet actif (INDIVIDU/VÉHICULE
        // ou AFD). Dès qu'une recherche est tapée, on cherche dans LES DEUX référentiels à la fois --
        // l'agent n'a pas à deviner dans quel onglet se trouve le code qu'il cherche (voir addToCart,
        // qui bascule automatiquement sur le bon onglet au moment de la sélection).
        if (query.length < INFRACTION_MIN_SEARCH) {
            return (usingAfd ? afdReferentiel : referentiel).slice(0, INFRACTION_DEFAULT_COUNT);
        }
        const combined = referentiel.concat(afdReferentiel);
        return combined
            .filter(it => normalizeSearch(it.natinf).includes(query) || normalizeSearch(it.label).includes(query))
            .slice(0, INFRACTION_SEARCH_COUNT);
    }

    infractionSearch.addEventListener("input", () => renderInfractionList(filteredReferentiel()));

    // ---------- Panier ----------
    function addToCart(infraction) {
        // La recherche mélange les deux référentiels (voir filteredReferentiel) -- si l'agent
        // sélectionne une infraction qui n'appartient pas à l'onglet actif, on bascule dessus
        // automatiquement plutôt que de le laisser mélanger AFD et NATINF classique dans un même
        // dossier (setMode vide le panier, donc on l'appelle avant d'y ajouter l'infraction cliquée).
        const isAfd = String(infraction.natinf || "").toUpperCase().startsWith("AFD");
        if (isAfd !== usingAfd) setMode(isAfd ? "afd" : "person");

        if (cart.some(inf => inf.natinf === infraction.natinf)) return;
        cart.push(infraction);
        renderCart();
        renderInfractionList(filteredReferentiel());
    }

    function removeFromCart(natinf) {
        cart = cart.filter(inf => inf.natinf !== natinf);
        renderCart();
        renderInfractionList(filteredReferentiel());
    }

    function renderCart() {
        if (!cart.length) {
            cartList.innerHTML = `<div class="empty">Aucune infraction sélectionnée</div>`;
        } else {
            cartList.innerHTML = cart.map(inf => `
                <div class="pve-cart-row">
                    <div class="pve-cart-row-main">
                        <div class="pve-cart-natinf">NATINF ${escapeHtml(inf.natinf)}</div>
                        <div class="pve-cart-label">${escapeHtml(inf.label)}</div>
                    </div>
                    <div class="pve-cart-amount">${formatAmount(inf.amount)}</div>
                    <button class="pve-cart-remove" type="button" data-natinf="${escapeHtml(inf.natinf)}">×</button>
                </div>
            `).join("");
            cartList.querySelectorAll(".pve-cart-remove").forEach(el => {
                el.addEventListener("click", () => removeFromCart(el.getAttribute("data-natinf")));
            });
        }

        const total = cart.reduce((sum, inf) => sum + (Number(inf.amount) || 0), 0);
        cartTotal.textContent = `${total}€`;
        updateValidateState();
    }

    function updateValidateState() {
        const hasTarget = mode === "person" ? !!(target && target.identifier) : !!(target && target.ownerIdentifier);
        const ready = hasTarget && cart.length > 0 && !!selectedCommune && dateTimeToMysql(dateInput.value, timeInput.value);
        validateBtn.disabled = !ready;
    }

    dateInput.addEventListener("input", updateValidateState);
    timeInput.addEventListener("input", updateValidateState);

    // ---------- Validation / envoi du PV ----------
    validateBtn.addEventListener("click", async () => {
        const citizenIdentifier = mode === "vehicle" ? (target && target.ownerIdentifier) : (target && target.identifier);
        if (!citizenIdentifier || !cart.length) {
            showToast("Dossier incomplet.", "error");
            return;
        }

        const dateInfraction = dateTimeToMysql(dateInput.value, timeInput.value);
        if (!dateInfraction) {
            showToast("Date ou heure invalide.", "error");
            return;
        }

        validateBtn.disabled = true;

        const res = await post("createDossier", {
            citizenIdentifier,
            infractions: cart,
            dateInfraction,
            commune: selectedCommune,
            mode,
            vehiclePlate: mode === "vehicle" ? (target && target.plate) : null
        });

        if (!res || !res.success) {
            showToast((res && res.message) || "Erreur lors de la validation du dossier.", "error");
            updateValidateState();
            return;
        }

        showToast(
            res.autoPaid
                ? `Dossier validé. ${res.totalAmount}€ prélevés automatiquement.`
                : res.invoiced
                    ? `Dossier validé. Facture de ${res.totalAmount}€ envoyée.`
                    : `Dossier validé. Facture de ${res.totalAmount}€ en attente (contrevenant hors ligne).`,
            "success"
        );

        cart = [];
        target = null;
        personResult.hidden = true;
        vehicleResult.hidden = true;
        personSearch.value = "";
        plateInput.value = "";
        communeInput.value = "";
        selectedCommune = "";
        renderCart();
        renderInfractionList(filteredReferentiel());
    });

    // ---------- Historique ----------
    function paymentTag(row) {
        if (row.invoiceStatus === "paid") return `<span class="pve-tag green">Payé</span>`;
        if (row.invoiceStatus === "sent") return `<span class="pve-tag">Facture envoyée</span>`;
        return `<span class="pve-tag red">En attente</span>`;
    }

    function histQuery() {
        const value = histSearch.trim();
        return value.length >= HIST_MIN_SEARCH ? value : "";
    }

    function renderHistory(rows) {
        const searching = histQuery() !== "";
        const hint = searching
            ? ""
            : `<div class="empty" style="grid-column: 1 / -1;">Seuls les 4 derniers dossiers sont affichés. Recherchez un nom (5 lettres minimum) pour voir les autres.</div>`;
        if (!rows.length) {
            histList.innerHTML = `<div class="empty">Aucun dossier trouvé.</div>${hint}`;
            return;
        }
        histList.innerHTML = rows.map(row => {
            const isVehicle = row.mode === "vehicle";
            const title = isVehicle ? (row.vehiclePlate || "—") : (row.citizenName || "—");
            const statusClass = row.invoiceStatus === "paid" ? "status-paid" : row.invoiceStatus === "sent" ? "" : "status-pending";
            return `
                <div class="pve-hist-item ${statusClass}">
                    <div class="pve-hist-item-top">
                        <div class="pve-hist-item-title">${escapeHtml(title)}</div>
                        <div class="pve-hist-item-amount">${formatAmount(row.totalAmount || 0)}</div>
                    </div>
                    <div class="pve-hist-item-sub">${escapeHtml(row.commune || "—")} · ${escapeHtml(row.dateInfraction || "—")}</div>
                    <div class="pve-hist-item-sub">${escapeHtml(row.infractionCount || 1)} infraction(s) : NATINF ${escapeHtml(row.infractionCodes || "—")}</div>
                    <div class="pve-hist-item-sub">Agent : ${escapeHtml(row.officerName || "—")}${row.officerService ? ` - ${escapeHtml(row.officerService)}` : ""}</div>
                    ${isVehicle && row.ownerName ? `<div class="pve-hist-item-sub">Propriétaire : ${escapeHtml(row.ownerName)}</div>` : ""}
                    <div class="pve-hist-item-tags">
                        <span class="pve-tag">${isVehicle ? "Véhicule" : "Individu"}</span>
                        ${isDossierAfd(row) ? `<span class="pve-tag orange">AFD</span>` : ""}
                        ${paymentTag(row)}
                    </div>
                </div>
            `;
        }).join("") + hint;
    }

    // Aucune colonne dédiée en base : un dossier AFD se reconnaît uniquement à ses codes NATINF,
    // tous préfixés "AFD" (voir PveConfig.AfdInfractions) -- même principe que le neo phone.
    function isDossierAfd(row) {
        return String(row.infractionCodes || "").toUpperCase().includes("AFD");
    }

    // Filtres (individu / véhicule / AFD / payé) et recherche par nom : appliqués par le serveur.
    let histRequestId = 0;
    async function loadHistory() {
        const requestId = ++histRequestId;
        const query = histQuery();
        histLoadedQuery = query;
        histList.innerHTML = `<div class="empty">Chargement...</div>`;
        const serverMode = (histFilter === "all" || histFilter === "afd") ? null : histFilter;
        const res = await post("getHistory", { mode: serverMode, afd: histFilter === "afd", status: statusFilter, query });
        if (requestId !== histRequestId) return; // une requête plus récente a été lancée entre-temps
        if (!res || (!Array.isArray(res) && res.success === false)) {
            histList.innerHTML = `<div class="empty">${escapeHtml((res && res.message) || "Erreur lors du chargement.")}</div>`;
            return;
        }
        histRows = Array.isArray(res) ? res : [];
        renderHistory(histRows);
    }

    function setHistFilter(next, activeBtn) {
        histFilter = next;
        [filterAll, filterPerson, filterVehicle, filterAfd].forEach(btn => btn.classList.remove("active"));
        activeBtn.classList.add("active");
        loadHistory();
    }

    const statusFilterCycle = ["all", "paid", "unpaid"];
    const statusFilterLabels = { all: "TRIER : TOUS", paid: "TRIER : PAYÉ", unpaid: "TRIER : EN ATTENTE" };

    function cycleStatusFilter() {
        const nextIndex = (statusFilterCycle.indexOf(statusFilter) + 1) % statusFilterCycle.length;
        statusFilter = statusFilterCycle[nextIndex];
        statusFilterBtn.textContent = statusFilterLabels[statusFilter];
        loadHistory();
    }

    filterAll.addEventListener("click", () => setHistFilter("all", filterAll));
    filterPerson.addEventListener("click", () => setHistFilter("person", filterPerson));
    filterVehicle.addEventListener("click", () => setHistFilter("vehicle", filterVehicle));
    filterAfd.addEventListener("click", () => setHistFilter("afd", filterAfd));

    statusFilterBtn.addEventListener("click", cycleStatusFilter);

    // Nouvelle requête seulement quand la recherche utile change (moins de 5 lettres = les 4
    // derniers dossiers), après une courte pause de frappe.
    histSearchInput.addEventListener("input", () => {
        histSearch = histSearchInput.value;
        clearTimeout(histSearchTimer);
        if (histQuery() === histLoadedQuery) return;
        histSearchTimer = setTimeout(loadHistory, 400);
    });

    // ---------- Cycle de vie NUI ----------
    async function loadReferentiel() {
        const res = await post("getReferentiel");
        referentiel = (res && res.infractions) || [];
        afdReferentiel = (res && res.afdInfractions) || [];
        renderInfractionList(filteredReferentiel());
        communes = (res && res.communes) || [];
    }

    function resetForm() {
        setMode("person");
        cart = [];
        renderCart();
        refreshDatetime();
        communeInput.value = "";
        selectedCommune = "";
        communeSuggestions.innerHTML = "";
        showNew();
    }

    backButton.addEventListener("click", () => {
        post("backToCheops");
        body.classList.add("closed");
    });

    closeButton.addEventListener("click", () => {
        post("close");
        body.classList.add("closed");
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            post("close");
            body.classList.add("closed");
        }
    });

    window.addEventListener("message", event => {
        const data = event.data || {};
        if (data.action === "open") {
            body.classList.remove("closed");
            document.getElementById("user").textContent = `${data.firstName || ""} ${data.lastName || ""}`.trim() || "—";
            document.getElementById("service").textContent = data.service || "—";
            document.getElementById("grade").textContent = data.grade || "—";
            canVerbalize = data.canVerbalize !== false;
            tabNew.hidden = !canVerbalize;
            if (!hasInitialized) {
                hasInitialized = true;
                resetForm();
            }
            if (canVerbalize) loadReferentiel();

            setTimeout(function () {
                document.body.setAttribute("tabindex", "-1");
                document.body.focus({ preventScroll: true });
            }, 50);
        }
        if (data.action === "close") {
            body.classList.add("closed");
        }
        if (data.action === "vehicleNotif") {
            const payload = data.payload || {};
            const meta = payload.autoPaid ? "Prélevé automatiquement" : payload.invoiced ? "Facture envoyée" : "Facture en attente";
            showToast(`PV dressé sur votre véhicule ${payload.plate || ""} — ${payload.totalAmount || 0}€ (${meta}).`, "error");
        }
    });

    refreshDatetime();
});
