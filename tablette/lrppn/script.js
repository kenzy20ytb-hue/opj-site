function resolveNuiResourceName() {
    if (typeof GetParentResourceName === "function") {
        return GetParentResourceName();
    }

    try {
        if (window.parent && typeof window.parent.GetParentResourceName === "function") {
            return window.parent.GetParentResourceName();
        }
    } catch (_) {}

    const hostname = String(window.location.hostname || "");
    if (hostname.startsWith("cfx-nui-")) {
        return hostname.slice(8);
    }

    return "cheops_verdier";
}

const NUI_RESOURCE = resolveNuiResourceName();

document.addEventListener("DOMContentLoaded", function () {
    const body = document.body;
    const results = document.getElementById("results");
    const detail = document.getElementById("detail");
    const query = document.getElementById("query");
    const statusFilter = document.getElementById("status-filter");
    const searchMessage = document.getElementById("search-message");
    const addPvButton = document.getElementById("add-pv");
    const closeProcedureButton = document.getElementById("close-procedure");
    const homeView = document.getElementById("home-view");
    const workspace = document.getElementById("workspace");
    const homeButton = document.getElementById("home-lrppn");
    const homeMessage = document.getElementById("home-message");
    const adminButton = document.getElementById("side-admin");
    const signalisationButton = document.getElementById("side-signalisation");
    const signalisationView = document.getElementById("signalisation-view");
    const signalisationSearch = document.getElementById("signalisation-search");
    const signalisationResults = document.getElementById("signalisation-results");
    const signalisationSearchMessage = document.getElementById("signalisation-search-message");
    const signalisationCard = document.getElementById("signalisation-card");
    const signalisationEmpty = document.getElementById("signalisation-empty");
    const signalisationMessage = document.getElementById("signalisation-message");
    const signalisationGalleryModal = document.getElementById("signalisation-gallery-modal");
    const signalisationGallery = document.getElementById("signalisation-gallery");
    const signalisationGalleryMessage = document.getElementById("signalisation-gallery-message");

    const draftModal = document.getElementById("draft-modal");
    const confirmModal = document.getElementById("confirm-modal");
    const confirmMessage = document.getElementById("confirm-message");
    const confirmCancel = document.getElementById("confirm-cancel");
    const confirmDelete = document.getElementById("confirm-delete");
    let confirmAction = null;
    const judgmentModal = document.getElementById("pv-modal");
    const exportRequestModal = document.getElementById("export-request-modal");
    const exportRequestName = document.getElementById("export-request-name");
    const exportRequestReason = document.getElementById("export-request-reason");
    let exportRequestedBy = "";
    let exportReason = "";
    const draftKind = document.getElementById("draft-kind");
    const draftPreview = document.getElementById("draft-preview");
    const citizenSearch = document.getElementById("citizen-search");
    const citizenResults = document.getElementById("citizen-results");
    const officersList = document.getElementById("officers-list");
    const objectsList = document.getElementById("objects-list");
    const friskObjectsList = document.getElementById("frisk-objects-list");
    const perquisitionDecouvertesList = document.getElementById("perquisition-decouvertes-list");
    const signatureCanvas = document.getElementById("signature-pad");
    const signatureCtx = signatureCanvas.getContext("2d");
    let isSigning = false;
    let currentSignature = "";
    const judgmentSignatureCanvas = document.getElementById("judgment-signature-pad");
    const judgmentSignatureCtx = judgmentSignatureCanvas.getContext("2d");
    let isJudgmentSigning = false;
    let currentJudgmentSignature = "";
    const NATIONAL_CHEF_PATROUILLE = "Commissaire Général Antoine ROMPEZ, chef de la circonscription de sécurité de proximité de Saint-Denis, officier de police judiciaire";
    // La gendarmerie a sa propre chaîne de commandement locale -- ce n'est pas un commissaire
    // (grade de police) qui commande une compagnie de gendarmerie.
    const GENDARMERIE_CHEF_PATROUILLE = "Capitaine Julien MARCHAND, commandant de la compagnie de gendarmerie départementale d'Évry, officier de police judiciaire";

    function isGendarmerieJob() {
        return ["gendarmerie", "gendarme"].includes(String(currentJobName || "").toLocaleLowerCase("fr-FR"));
    }

    function defaultChefPatrouille() {
        return isGendarmerieJob() ? GENDARMERIE_CHEF_PATROUILLE : NATIONAL_CHEF_PATROUILLE;
    }

    function defaultRapportDestinataire() {
        if (currentRole === "municipal") return "MONSIEUR LE CHEF DE SERVICE DE LA POLICE MUNICIPALE";
        if (isGendarmerieJob()) return "MON COMMANDANT";
        return "MONSIEUR LE COMMISSAIRE";
    }

    const kindLabels = {
        INTERPELLATION: "PROCÈS-VERBAL D'INTERPELLATION",
        GARDE_A_VUE: "NOTIFICATION DE PLACEMENT EN GARDE À VUE",
        RAPPORT_MAD: "RAPPORT DE MISE À DISPOSITION",
        PLAINTE: "PROCÈS-VERBAL DE PLAINTE",
        RENSEIGNEMENT: "PROCÈS-VERBAL DE RENSEIGNEMENT",
        AUDITION: "PROCÈS-VERBAL D'AUDITION",
        RAPPORT: "RAPPORT",
        CONSTATATION: "PROCÈS-VERBAL DE CONSTATATION",
        REQUISITION: "PROCÈS-VERBAL DE RÉQUISITION",
        PERQUISITION: "PROCÈS-VERBAL DE PERQUISITION"
    };

    // La Police Municipale ne rédige jamais de procès-verbal -- tout passe par un rapport, quelle
    // que soit la nature du document (garde à vue, interpellation, etc.).
    const municipalKindLabels = {
        INTERPELLATION: "RAPPORT D'INTERPELLATION",
        GARDE_A_VUE: "RAPPORT DE GARDE À VUE",
        RAPPORT_MAD: "RAPPORT DE MISE À DISPOSITION",
        PLAINTE: "RAPPORT DE PLAINTE",
        RENSEIGNEMENT: "RAPPORT DE RENSEIGNEMENT",
        AUDITION: "RAPPORT D'AUDITION",
        RAPPORT: "RAPPORT",
        CONSTATATION: "RAPPORT DE CONSTATATION",
        REQUISITION: "RAPPORT DE RÉQUISITION",
        PERQUISITION: "RAPPORT DE PERQUISITION"
    };

    function labelFor(kind) {
        const labels = currentRole === "municipal" ? municipalKindLabels : kindLabels;
        return labels[kind] || kindLabels[kind] || kind;
    }

    // En-tête du papier : la Police Nationale dépend du Ministère de l'Intérieur, la Police
    // Municipale dépend de la Mairie -- deux hiérarchies différentes, donc deux en-têtes différents.
    const NATIONAL_LETTERHEAD = "RÉPUBLIQUE FRANÇAISE<br><br>MINISTÈRE DE L'INTÉRIEUR<br><br>DIRECTION GÉNÉRALE DE LA POLICE NATIONALE<br><br>PRÉFECTURE DE POLICE<br><br>----------<br><br>CIRCONSCRIPTION DE SÉCURITÉ DE PROXIMITÉ DE SAINT-DENIS";
    const MUNICIPAL_LETTERHEAD = "<img src=\"pm.png\" class=\"pm-crest\" alt=\"Police Municipale\"><br>RÉPUBLIQUE FRANÇAISE<br><br>MAIRIE DE SAINT-DENIS<br><br>POLICE MUNICIPALE<br><br>DIRECTION DE LA POLICE MUNICIPALE<br><br>----------<br><br>POSTE DE POLICE MUNICIPALE DE SAINT-DENIS";
    // Même trame de PV que la PN (mêmes articles, même structure) -- seul l'en-tête institutionnel
    // change pour refléter la chaîne de commandement de la Gendarmerie Nationale.
    const GENDARMERIE_LETTERHEAD = "RÉPUBLIQUE FRANÇAISE<br>MINISTÈRE DE L'INTÉRIEUR<br><br>DIRECTION GÉNÉRALE DE LA GENDARMERIE NATIONALE<br><br>RÉGION DE GENDARMERIE D'ÎLE-DE-FRANCE<br>ZONE DE DÉFENSE ET DE SÉCURITÉ DE PARIS<br><br>GROUPEMENT DE GENDARMERIE DÉPARTEMENTALE DE L'ESSONNE<br><br>COMPAGNIE DE GENDARMERIE DÉPARTEMENTALE D'ÉVRY<br><br>BRIGADE TERRITORIALE AUTONOME D'ÉVRY";

    function letterheadFor(authorService) {
        if (authorService === "POLICE MUNICIPALE") return MUNICIPAL_LETTERHEAD;
        if (authorService === "GENDARMERIE NATIONALE") return GENDARMERIE_LETTERHEAD;
        return NATIONAL_LETTERHEAD;
    }

    function paperTitleFor(authorService) {
        return authorService === "POLICE MUNICIPALE" ? "RAPPORT" : "PROCÈS-VERBAL";
    }

    // La PM compte trois qualités possibles (APJA de base, APJ et OPJ pour les gradés
    // habilités), contre APJ/OPJ seulement côté PN.
    function qualityOptionsFor(isMunicipal) {
        return isMunicipal
            ? [["APJA", "AGENT DE POLICE JUDICIAIRE ADJOINT"], ["APJ", "AGENT DE POLICE JUDICIAIRE"], ["OPJ", "OFFICIER DE POLICE JUDICIAIRE"]]
            : [["APJ", "AGENT DE POLICE JUDICIAIRE"], ["OPJ", "OFFICIER DE POLICE JUDICIAIRE"]];
    }

    function municipalQualityNoun(quality, plural) {
        const forms = {
            OPJ: ["Officier de Police Judiciaire", "Officiers de Police Judiciaire"],
            APJ: ["Agent de Police Judiciaire", "Agents de Police Judiciaire"],
            APJA: ["Agent de Police Judiciaire Adjoint", "Agents de Police Judiciaire Adjoints"]
        };
        const pair = forms[quality] || forms.APJA;
        return plural ? pair[1] : pair[0];
    }

    const identitySections = {
        INTERPELLATION: { title: "IDENTITE MEC", placeholder: "AUCUN AUTEUR SÉLECTIONNÉ" },
        GARDE_A_VUE: { title: "IDENTITE MEC", placeholder: "AUCUN AUTEUR SÉLECTIONNÉ" },
        RAPPORT_MAD: { title: "IDENTITE MEC", placeholder: "AUCUN AUTEUR SÉLECTIONNÉ" },
        PLAINTE: { title: "IDENTITE DU PLAIGNANT", placeholder: "AUCUN PLAIGNANT SÉLECTIONNÉ" },
        RENSEIGNEMENT: { title: "IDENTITE DE LA SOURCE (OPTIONNEL)", placeholder: "AUCUNE SOURCE SÉLECTIONNÉE" },
        AUDITION: { title: "IDENTITE DE LA PERSONNE ENTENDUE", placeholder: "AUCUNE PERSONNE ENTENDUE SÉLECTIONNÉE" },
        CONSTATATION: { title: "IDENTITE CONCERNÉE (OPTIONNEL)", placeholder: "AUCUNE PERSONNE SÉLECTIONNÉE" },
        RAPPORT: { title: "IDENTITE CONCERNÉE (OPTIONNEL)", placeholder: "AUCUNE PERSONNE SÉLECTIONNÉE" },
        REQUISITION: { title: "IDENTITE CONCERNÉE (OPTIONNEL)", placeholder: "AUCUNE PERSONNE SÉLECTIONNÉE" },
        PERQUISITION: { title: "IDENTITE DE L'OCCUPANT", placeholder: "AUCUN OCCUPANT SÉLECTIONNÉ" }
    };

    const typeCodes = {
        INTERPELLATION: "INTERPELLATION",
        GARDE_A_VUE: "GARDE_A_VUE",
        RAPPORT_MAD: "RAPPORT_MAD",
        PLAINTE: "PLAINTE",
        RENSEIGNEMENT: "RENSEIGNEMENT",
        AUDITION: "AUDITION",
        RAPPORT: "RAPPORT",
        CONSTATATION: "CONSTATATION",
        REQUISITION: "REQUISITION",
        PERQUISITION: "PERQUISITION"
    };

    const gradeOptions = [
        ["PA", "Policier Adjoint"], ["GPX", "Gardien de la Paix"], ["GPXS", "Gardien de la Paix Stagiaire"],
        ["S/B", "Sous-Brigadier"], ["BIER", "Brigadier de Police"],
        ["B/C", "Brigadier-chef"], ["MJR", "Major de Police"],
        ["MEEX", "Major"], ["RULP", "Major RULP"],
        ["LTN", "Lieutenant"], ["CNE", "Capitaine"], ["CDT", "Commandant"],
        ["CDTD", "Commandant Divisionnaire"], ["CRE", "Commissaire"],
        ["CD", "Commissaire Divisionnaire"], ["CG", "Commissaire Général"]
    ];

    // Grades propres à la Police Municipale -- ce ne sont pas les mêmes que ceux de la Police
    // Nationale ci-dessus (basé sur les libellés déjà utilisés ailleurs dans la suite CHEOPS).
    const municipalGradeOptions = [
        ["GS", "Gardien Stagiaire"], ["GB", "Gardien Brigadier"],
        ["BCP", "Brigadier-chef Principal"], ["CDS", "Chef de Service"],
        ["CDS-P", "Chef de Service Principal"], ["CDP", "Chef de Police"],
        ["DIR", "Directeur"], ["DIR-P", "Directeur Principal"]
    ];

    // Anciennes abréviations PM (grille de grades précédente) : plus proposées à la saisie, mais
    // conservées pour que les rapports déjà enregistrés continuent d'afficher un grade lisible.
    const legacyMunicipalGradeOptions = [
        ["GT", "Gardien Titulaire"], ["GP", "Gardien Principal"],
        ["BRI", "Brigadier"], ["BRC", "Brigadier-chef"],
        ["BRCP", "Brigadier-chef Principal"], ["CDSS", "Chef de Service"],
        ["DA", "Directeur Adjoint"]
    ];

    // Grades propres à la Gendarmerie Nationale -- même logique hiérarchique que la Police
    // Nationale (mêmes PV, mêmes articles), mais les intitulés de grade sont ceux de la
    // Gendarmerie. Abréviations choisies pour ne pas entrer en collision avec celles de la PN.
    const gendarmerieGradeOptions = [
        ["GAV", "Gendarme Adjoint Volontaire"], ["GND", "Gendarme"],
        ["MDL", "Maréchal des Logis"], ["MDC", "Maréchal des Logis-Chef"],
        ["ADJ", "Adjudant"], ["ADC", "Adjudant-Chef"],
        ["MAJ", "Major"], ["SLT", "Sous-Lieutenant"],
        ["LTG", "Lieutenant"], ["CEN", "Chef d'Escadron"],
        ["LCL", "Lieutenant-Colonel"], ["COL", "Colonel"]
    ];

    let currentRole = "";
    let currentJobName = "";
    let currentJobGrade = 0;
    let isAdministrator = false;
    let workspaceMode = "";
    // Filtre optionnel appliqué à la liste des procédures quand on entre par la grille "PLAINTES"
    // (ex. "PLAINTE") -- vide pour les onglets RÉDACTION PJ, qui voient tous les dossiers.
    let workspaceDocumentKind = "";
    let currentProcedureId = null;
    let hasInitialized = false;
    let currentData = null;
    let selectedPvId = null;
    let selectedCitizen = null;
    let draftMode = "create";
    let editingPv = null;
    let officers = [];
    let seizedObjects = [];
    let friskObjects = [];
    let perquisitionDecouvertes = [];
    let judgmentFacts = [];
    let citizenSearchTimer = null;
    let officerSearchTimer = null;
    let currentUser = { name: "", grade: "", service: "" };
    let signalisationCitizen = null;
    // Photo choisie dans la galerie du téléphone, pas encore enregistrée ({ media })
    let signalisationPhoneChoice = null;

    const officerDatalist = document.createElement("datalist");
    officerDatalist.id = "officer-suggestions";
    document.body.appendChild(officerDatalist);

    // Ce qui est déjà chargé n'est pas redemandé au serveur : listes (par recherche / statut /
    // type) et procédures ouvertes restent en mémoire tant que le LRPPN est ouvert. Tout est vidé
    // dès qu'une modification réussit (création, PV ajouté / modifié / supprimé, clôture...).
    const listCache = new Map();
    const procedureCache = new Map();
    const MUTATING_CALLS = new Set(["createProcedure", "addPv", "updatePv", "closeProcedure", "deletePv", "deleteProcedure"]);

    function clearLrppnCache() {
        listCache.clear();
        procedureCache.clear();
        pvLoading.clear();
    }

    // Texte d'un PV : chargé au premier clic seulement (lrppn:getPv), puis gardé sur l'objet PV de
    // la procédure en mémoire -- un second clic ne redemande rien au serveur.
    const pvLoading = new Map();
    function ensurePvLoaded(pv) {
        if (!pv || pv._loaded) return Promise.resolve(pv);
        if (!pvLoading.has(pv.id)) {
            pvLoading.set(pv.id, post("getPv", { id: pv.id }).then(result => {
                pvLoading.delete(pv.id);
                if (result && result.success) {
                    pv.content = result.content || "";
                    pv.structured_data = result.structured_data;
                    pv._loaded = true;
                } else {
                    pv._loadError = (result && result.message) || "PV INDISPONIBLE";
                }
                return pv;
            }));
        }
        return pvLoading.get(pv.id);
    }

    function post(name, data) {
        return fetch(`https://${NUI_RESOURCE}/lrppn:${name}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data || {})
        }).then(response => response.json())
            .then(result => {
                if (MUTATING_CALLS.has(name) && result && result.success) clearLrppnCache();
                return result;
            })
            .catch(() => ({ success: false, message: "LE LRPPN NE RÉPOND PAS" }));
    }

    function escapeHtml(value) {
        const div = document.createElement("div");
        div.textContent = String(value == null ? "" : value);
        return div.innerHTML;
    }

    function formatFirstName(value) {
        return String(value || "").toLocaleLowerCase("fr-FR")
            .replace(/(^|[\s'’-])([a-zà-öø-ÿ])/giu, (_, separator, letter) =>
                separator + letter.toLocaleUpperCase("fr-FR"));
    }

    function formatDate(value, withTime = true) {
        if (!value) return "—";
        // oxmysql peut renvoyer les colonnes DATETIME sous forme de timestamp numérique
        // (millisecondes depuis epoch) plutôt qu'une chaîne "YYYY-MM-DD..." -- à traiter à part.
        if (typeof value === "number") {
            const numericDate = new Date(value);
            if (Number.isNaN(numericDate.getTime())) return "—";
            const numericFormatted = numericDate.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
            if (!withTime) return numericFormatted;
            return `${numericFormatted} - ${numericDate.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
        }
        const iso = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
        const dateOnly = iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : "";
        const date = new Date(String(value).replace(" ", "T"));
        if (Number.isNaN(date.getTime())) return dateOnly || escapeHtml(value);
        const formatted = dateOnly || date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
        if (!withTime || String(value).length <= 10) return formatted;
        return `${formatted} - ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
    }

    function todayIso() {
        const now = new Date();
        return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    }

    function currentTime() {
        return new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false });
    }

    // Les <input type="time"> natifs affichent parfois un format AM/PM selon la locale du client
    // CEF, hors de notre contrôle -- on utilise donc un simple champ texte avec un masque HH:MM
    // forcé, qui garantit un format 24h quel que soit le poste du joueur.
    function attachTimeMask(input) {
        input.addEventListener("input", () => {
            let digits = input.value.replace(/\D/g, "").slice(0, 4);
            if (digits.length >= 3) digits = `${digits.slice(0, 2)}:${digits.slice(2)}`;
            input.value = digits;
        });
        input.addEventListener("blur", () => {
            const match = input.value.match(/^(\d{1,2}):?(\d{1,2})?$/);
            if (!match) { input.value = ""; return; }
            const hours = Math.min(23, parseInt(match[1], 10) || 0);
            const minutes = Math.min(59, parseInt(match[2], 10) || 0);
            input.value = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
        });
    }

    function yearInWords(year) {
        const number = Number(year);
        const units = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
        const teens = ["dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
        const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
        const tail = number - 2000;
        if (tail <= 0 || tail >= 100) return String(year);
        if (tail < 10) return `deux mille ${units[tail]}`;
        if (tail < 20) return `deux mille ${teens[tail - 10]}`;
        if (tail < 70) {
            const ten = Math.floor(tail / 10);
            const unit = tail % 10;
            return `deux mille ${tens[ten]}${unit === 1 ? " et un" : unit ? `-${units[unit]}` : ""}`;
        }
        return `deux mille ${tail}`;
    }

    function parseStructured(value) {
        if (!value) return {};
        if (typeof value === "object") return value;
        try { return JSON.parse(value); } catch (_) { return {}; }
    }

    // Sans recherche (ou moins de 3 caractères) : les 10 dernières procédures seulement (même règle
    // côté serveur, lrppn:listProcedures).
    const LIST_MIN_SEARCH = 3;

    async function listProcedures() {
        searchMessage.textContent = "";
        const typed = query.value.trim();
        const params = { query: typed.length >= LIST_MIN_SEARCH ? typed : "", status: statusFilter.value, documentKind: workspaceDocumentKind || "" };
        const key = JSON.stringify(params);
        let response = listCache.get(key);
        if (!response) {
            results.innerHTML = '<div class="empty">RECHERCHE EN COURS…</div>';
            response = await post("listProcedures", params);
            if (response && response.success) listCache.set(key, response);
        }
        if (!response.success) {
            results.innerHTML = '<div class="empty">RECHERCHE IMPOSSIBLE</div>';
            searchMessage.textContent = response.message || "ERREUR SERVEUR";
            return;
        }
        const hint = params.query
            ? ""
            : '<div class="empty">SEULES LES 10 DERNIÈRES PROCÉDURES SONT AFFICHÉES. RECHERCHEZ (3 CARACTÈRES MINIMUM) POUR LES AUTRES.</div>';
        if (!response.results || response.results.length === 0) {
            results.innerHTML = '<div class="empty">AUCUNE PROCÉDURE TROUVÉE</div>' + hint;
            return;
        }
        results.innerHTML = response.results.map(row => `
            <div class="result${Number(row.id) === Number(currentProcedureId) ? " active" : ""}" data-procedure-id="${Number(row.id)}" data-status="${escapeHtml(row.statut)}">
                <div class="result-number">PROCÉDURE ${escapeHtml(row.procedure_number)}</div>
                <div class="result-object">${escapeHtml(row.infraction || row.objet)}</div>
                <div class="result-meta">C/ ${escapeHtml(row.primary_subject_name || "NON RENSEIGNÉ")} · ${escapeHtml(row.statut)} · ${Number(row.pv_count) || 0} PV</div>
            </div>`).join("") + hint;
    }

    // Plusieurs personnes distinctes peuvent être mises en cause dans la même procédure (une par
    // PV) -- la consultation doit toutes les lister, pas seulement le "primary_subject_name"
    // dénormalisé sur la procédure.
    function procedurePersonsLabel() {
        const procedure = currentData.procedure;
        const seen = new Set();
        const names = [];
        (currentData.pvs || []).forEach(pv => {
            const name = String(pv.subject_name || "").trim();
            if (!name) return;
            const key = name.toLocaleUpperCase("fr-FR");
            if (seen.has(key)) return;
            seen.add(key);
            names.push(name);
        });
        if (!names.length) {
            names.push(String((procedure && (procedure.primary_subject_name || procedure.personnes_concernees)) || "NON RENSEIGNÉ"));
        }
        return names.map(name => `C/ ${name}`).join(", ");
    }

    function renderProcedure() {
        const procedure = currentData.procedure;
        const pvs = currentData.pvs || [];
        const clicked = pvs.find(pv => Number(pv.id) === Number(selectedPvId)) || null;
        if (clicked && !clicked._loaded && !clicked._loadError) {
            const procedureData = currentData;
            ensurePvLoaded(clicked).then(() => {
                if (currentData === procedureData && Number(selectedPvId) === Number(clicked.id)) renderProcedure();
            });
        }
        // Le document n'est affiché qu'une fois le texte du PV chargé
        const selected = clicked && clicked._loaded ? clicked : null;
        const pvPlaceholder = !clicked
            ? "<div class=\"detail-empty\">CLIQUEZ SUR UN PV POUR L’AFFICHER</div>"
            : clicked._loadError
                ? `<div class="detail-empty">${escapeHtml(clicked._loadError)}</div>`
                : '<div class="detail-empty">CHARGEMENT DU PV…</div>';
        addPvButton.hidden = !currentData.canAdd || workspaceMode !== "continue";
        closeProcedureButton.hidden = !currentData.canClose || workspaceMode !== "close";

        const pvCards = pvs.map(pv => `
            <article class="pv-card${Number(pv.id) === Number(selectedPvId) ? " active" : ""}${pv.type === "JUGEMENT" ? " judgment" : ""}" data-pv-id="${Number(pv.id)}">
                <div class="pv-line"><span class="pv-number">${escapeHtml(pv.pv_number)}</span><span class="pv-type">${escapeHtml(pv.title || kindLabels[pv.document_kind] || pv.type_label || pv.type)}</span></div>
                <div class="pv-title">${escapeHtml(pv.title)}</div>
                <div class="pv-meta">PAR ${escapeHtml(pv.author_name)} · ${escapeHtml(pv.author_service)} · ${formatDate(pv.created_at)}</div>
            </article>`).join("");

        const editAllowed = selected && selected.can_edit && workspaceMode === "continue";
        const deletePvAllowed = selected && selected.can_delete && workspaceMode === "admin";
        const selectedStructured = selected ? parseStructured(selected.structured_data) : {};
        const selectedSignature = selectedStructured.signature || "";
        const affaireBlock = selected && selected.document_kind === "PLAINTE"
            ? `PLAIGNANT :\n${selected.subject_name || procedure.primary_subject_name || "PLAIGNANT"}\n\nMIS EN CAUSE :\n${selectedStructured.plainteAuteur || "X (INCONNU)"}`
            : `AFFAIRE :\nC/ ${selected ? (selected.subject_name || procedure.primary_subject_name || procedure.personnes_concernees || "AUTEUR") : ""}`;
        const documentHtml = selected ? `
            <section class="document">
                <div class="document-head">
                    <div class="document-title">${escapeHtml(selected.pv_number)} — ${escapeHtml(selected.title)}</div>
                    <div class="admin-actions">
                        ${editAllowed ? '<button class="btn" id="edit-pv" type="button">MODIFIER</button>' : ""}
                        ${deletePvAllowed ? '<button class="btn danger" id="delete-pv" type="button">SUPPRIMER LE PV</button>' : ""}
                    </div>
                </div>
                <article class="pv-paper${selected.type === "JUGEMENT" ? " judgment-paper" : ""} view-mode">
                    ${selected.type === "JUGEMENT" ? `
                    <section class="pv-paper-main">
                        <div class="judgment-header">
                            <div class="judgment-republic">RÉPUBLIQUE FRANÇAISE</div>
                            <div class="judgment-peuple">AU NOM DU PEUPLE FRANÇAIS</div>
                            <div class="judgment-tribunal">TRIBUNAL JUDICIAIRE DE BOBIGNY<br>CHAMBRE CORRECTIONNELLE</div>
                        </div>
                        <div class="pv-paper-title">JUGEMENT</div>
                        <div class="pv-header-number">${escapeHtml(selected.pv_number)}</div>
                        <div class="pv-editor">${escapeHtml(selected.content)}</div>
                        <div class="judgment-seal">
                            <img class="judgment-seal-marianne" src="mariannetj.png" alt="République Française">
                            ${selectedSignature ? `<img class="judgment-seal-signature" src="${selectedSignature}" alt="Signature">` : ""}
                        </div>
                    </section>` : `
                    <aside class="pv-paper-side">
                        <div class="republic">${letterheadFor(selected.author_service)}</div>
                        <div class="pv-side-block">${escapeHtml(`${affaireBlock}\n\n${selected.infraction || procedure.infraction || procedure.objet || "MOTIF DE L'INFRACTION"}\n\nOBJET :\n${selected.title || kindLabels[selected.document_kind] || selected.type_label || selected.type}`)}</div>
                    </aside>
                    <section class="pv-paper-main">
                        <div class="pv-paper-title">${paperTitleFor(selected.author_service)}</div>
                        <div class="pv-header-number">PV/${escapeHtml(selected.pv_number)}</div>
                        <div class="pv-editor">${escapeHtml(selected.content)}</div>
                        ${selectedSignature ? `<div class="document-signature"><img src="${selectedSignature}" alt="Signature"></div>` : ""}
                    </section>`}
                </article>
            </section>` : pvPlaceholder;

        detail.innerHTML = `
            <div class="procedure-head">
                <div><div class="procedure-number">PROCÉDURE ${escapeHtml(procedure.procedure_number)}</div><div class="procedure-object">${escapeHtml(procedure.infraction || procedure.objet)}</div><div class="procedure-persons">${escapeHtml(procedurePersonsLabel())}</div></div>
                <div class="procedure-head-actions">
                    <button class="btn" id="export-procedure" type="button">EXPORTER LA PROCÉDURE</button>
                    <span class="status${procedure.statut === "CLOTUREE" ? " closed" : ""}">${procedure.statut === "CLOTUREE" ? "CLÔTURÉE" : "OUVERTE"}</span>
                </div>
            </div>
            <div class="procedure-meta">
                <div class="meta-box"><div class="meta-label">CRÉÉE LE</div><div class="meta-value">${formatDate(procedure.created_at)}</div></div>
                <div class="meta-box"><div class="meta-label">PAR</div><div class="meta-value">${escapeHtml(procedure.created_by_name)}</div></div>
                <div class="meta-box"><div class="meta-label">SERVICE</div><div class="meta-value">${escapeHtml(procedure.created_by_service)}</div></div>
            </div>
            ${workspaceMode === "admin" ? '<div class="admin-actions"><button class="btn danger" id="delete-procedure" type="button">SUPPRIMER LA PROCÉDURE COMPLÈTE</button></div>' : ""}
            <div class="section-title">PROCÈS-VERBAUX DE LA PROCÉDURE</div><div class="pv-list">${pvCards}</div>${documentHtml}`;

        const editButton = document.getElementById("edit-pv");
        if (editButton) editButton.addEventListener("click", () => openDraft("edit", selected));
        const deletePvButton = document.getElementById("delete-pv");
        if (deletePvButton) deletePvButton.addEventListener("click", () => deletePv(selected));
        const deleteProcedureButton = document.getElementById("delete-procedure");
        if (deleteProcedureButton) deleteProcedureButton.addEventListener("click", deleteProcedure);
        const exportButton = document.getElementById("export-procedure");
        if (exportButton) exportButton.addEventListener("click", openExportRequest);
    }

    // Ouvre le petit formulaire (nom du demandeur + motif) obligatoire avant tout envoi -- ces
    // deux informations sont reprises dans l'embed Discord.
    //
    // Contrôle d'accès (confort d'UX uniquement -- le serveur revérifie tout depuis la base avant
    // d'envoyer, voir lrppn:sendProcedureToDiscord) : une procédure clôturée n'est exportable que
    // par un magistrat ; ouverte, police/gendarmerie/PM et magistrat peuvent l'exporter.
    function openExportRequest() {
        if (!currentData) return;

        if (currentData.procedure.statut === "CLOTUREE" && currentRole !== "magistrate") {
            searchMessage.textContent = "SEUL UN MAGISTRAT PEUT EXPORTER UNE PROCÉDURE CLÔTURÉE.";
            return;
        }

        const errorBox = document.getElementById("export-request-error");
        exportRequestName.value = "";
        exportRequestReason.value = "";
        if (errorBox) { errorBox.style.color = "var(--red)"; errorBox.textContent = ""; }
        exportRequestModal.hidden = false;
        setTimeout(() => exportRequestName.focus(), 0);
    }

    function withTimeout(promise, ms, message) {
        return Promise.race([
            promise,
            new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
        ]);
    }

    // Un résumé texte par PV (numéro, titre, personne concernée, motif, date, contenu complet) --
    // le serveur en fait un embed Discord par PV (voir lrppn:sendProcedureToDiscord).
    function buildPvSummaries() {
        return (currentData.pvs || []).map(pv => ({
            number: pv.pv_number,
            title: pv.title || kindLabels[pv.document_kind] || pv.type_label || pv.type,
            subject: pv.subject_name || "",
            infraction: pv.infraction || "",
            date: formatDate(pv.created_at),
            content: pv.content || "",
            isJudgment: pv.type === "JUGEMENT"
        }));
    }

    // Envoie la procédure sur le salon Discord dédié aux exports : un embed d'en-tête (numéro,
    // statut, personnes concernées, demandeur, motif) suivi d'un embed par PV (C/, MOTIF, DATE,
    // contenu). Simple JSON, aucun rendu d'image -- fiable, contrairement au PNG (abandonné :
    // le NUI de FiveM bloquait ou ralentissait trop la rasterisation côté client).
    async function sendProcedureToDiscord() {
        if (!currentData) return;
        const message = document.getElementById("export-request-error");
        const button = document.getElementById("export-request-confirm");
        if (message) { message.style.color = "var(--muted)"; message.textContent = "ENVOI SUR DISCORD EN COURS…"; }
        if (button) button.disabled = true;

        try {
            const procedure = currentData.procedure;
            // L'export contient le texte complet de tous les PV : on charge ceux pas encore ouverts.
            await Promise.all((currentData.pvs || []).map(ensurePvLoaded));
            if ((currentData.pvs || []).some(pv => !pv._loaded)) throw new Error("Impossible de charger tous les PV de la procédure.");
            const response = await withTimeout(post("sendProcedureToDiscord", {
                procedureId: procedure.id,
                procedureNumber: procedure.procedure_number,
                objet: procedure.infraction || procedure.objet || "",
                persons: procedurePersonsLabel(),
                requestedBy: exportRequestedBy,
                reason: exportReason,
                pvs: buildPvSummaries()
            }), 30000, "Le serveur ne répond pas.");

            if (message) {
                message.style.color = response.success ? "var(--green)" : "var(--red)";
                message.textContent = response.success
                    ? "PROCÉDURE ENVOYÉE SUR LE SALON DISCORD DES EXPORTS."
                    : (response.message || "ENVOI DISCORD IMPOSSIBLE.");
            }
        } catch (error) {
            console.error("[LRPPN export Discord]", error);
            if (message) {
                message.style.color = "var(--red)";
                message.textContent = `ENVOI IMPOSSIBLE${error && error.message ? " : " + error.message : ""}.`;
            }
        } finally {
            if (button) button.disabled = false;
        }
    }

    // refreshList = false : simple clic dans la liste, rien n'a changé côté serveur -> on met juste
    // la ligne en surbrillance au lieu de recharger toute la liste.
    async function loadProcedure(id, refreshList = true) {
        currentProcedureId = Number(id);
        let response = procedureCache.get(currentProcedureId);
        if (!response) {
            detail.innerHTML = '<div class="detail-empty">CHARGEMENT DE LA PROCÉDURE…</div>';
            response = await post("getProcedure", { id: currentProcedureId, light: true });
            if (response && response.success) procedureCache.set(currentProcedureId, response);
        }
        if (!response.success) {
            detail.innerHTML = `<div class="detail-empty">${escapeHtml(response.message || "PROCÉDURE INDISPONIBLE")}</div>`;
            return;
        }
        if ((workspaceMode === "continue" || workspaceMode === "close") && response.procedure.statut === "CLOTUREE") {
            detail.innerHTML = '<div class="detail-empty">PROCÉDURE CLÔTURÉE<br>MERCI D\'UTILISER L\'ONGLET CONSULTATION DE DOSSIER.</div>';
            return;
        }
        currentData = response;
        // Aucun PV ouvert d'office : son texte n'est chargé que si l'agent clique dessus.
        if (!response.pvs.some(pv => Number(pv.id) === Number(selectedPvId))) selectedPvId = null;
        renderProcedure();
        if (refreshList) {
            await listProcedures();
        } else {
            results.querySelectorAll("[data-procedure-id]").forEach(row => {
                row.classList.toggle("active", Number(row.dataset.procedureId) === currentProcedureId);
            });
        }
    }

    function showHome() {
        workspaceMode = "";
        workspaceDocumentKind = "";
        homeView.hidden = false;
        workspace.hidden = true;
        signalisationView.hidden = true;
        homeButton.hidden = true;
        addPvButton.hidden = true;
        closeProcedureButton.hidden = true;
        homeMessage.textContent = "";
        adminButton.classList.remove("visible");
    }

    function openWorkspace(mode, documentKind) {
        workspaceMode = mode;
        workspaceDocumentKind = documentKind || "";
        homeView.hidden = true;
        workspace.hidden = false;
        signalisationView.hidden = true;
        homeButton.hidden = false;
        addPvButton.hidden = true;
        closeProcedureButton.hidden = true;
        selectedPvId = null;
        currentProcedureId = null;
        currentData = null;
        detail.innerHTML = '<div class="detail-empty">SÉLECTIONNEZ UNE PROCÉDURE</div>';
        statusFilter.value = mode === "continue" || mode === "close" ? "OUVERTE" : "TOUTES";
        query.value = "";
        if (mode === "admin") adminButton.classList.add("visible");
        listProcedures();
    }

    function openSignalisation() {
        workspaceMode = "signalisation";
        homeView.hidden = true;
        workspace.hidden = true;
        signalisationView.hidden = false;
        homeButton.hidden = false;
        addPvButton.hidden = true;
        closeProcedureButton.hidden = true;
        adminButton.classList.remove("visible");

        signalisationCitizen = null;
        signalisationPhoneChoice = null;
        signalisationSearch.value = "";
        signalisationSearchMessage.textContent = "";
        signalisationResults.innerHTML = '<div class="empty">RECHERCHEZ UN CITOYEN</div>';
        signalisationCard.hidden = true;
        signalisationEmpty.hidden = false;
        signalisationMessage.textContent = "";
    }

    async function searchSignalisationCitizens() {
        const value = signalisationSearch.value.trim();
        signalisationSearchMessage.textContent = "";

        if (value.length < 2) {
            signalisationResults.innerHTML = '<div class="empty">SAISISSEZ AU MOINS 2 CARACTÈRES</div>';
            return;
        }

        signalisationResults.innerHTML = '<div class="empty">RECHERCHE EN COURS…</div>';
        const response = await post("searchCitizens", { query: value });

        if (!response.success) {
            signalisationResults.innerHTML = '<div class="empty">RECHERCHE IMPOSSIBLE</div>';
            signalisationSearchMessage.textContent = response.message || "ERREUR SERVEUR";
            return;
        }

        if (!response.results || response.results.length === 0) {
            signalisationResults.innerHTML = '<div class="empty">AUCUN CITOYEN TROUVÉ</div>';
            return;
        }

        signalisationResults.innerHTML = response.results.map((row, index) => `
            <button class="signalisation-result" type="button" data-signalisation-index="${index}">
                <div class="signalisation-result-name">${escapeHtml(String(row.lastname || "").toLocaleUpperCase("fr-FR"))} ${escapeHtml(formatFirstName(row.firstname))}</div>
                <div class="signalisation-result-meta">NÉ(E) LE ${formatDate(row.dateofbirth, false)}</div>
            </button>`).join("");

        signalisationResults.querySelectorAll("[data-signalisation-index]").forEach(button => {
            button.addEventListener("click", () => {
                selectSignalisationCitizen(response.results[Number(button.dataset.signalisationIndex)]);
            });
        });
    }

    async function selectSignalisationCitizen(row) {
        signalisationCitizen = {
            identifier: row.identifier || "",
            firstname: formatFirstName(row.firstname),
            lastname: String(row.lastname || "").toLocaleUpperCase("fr-FR"),
            dateofbirth: formatDate(row.dateofbirth, false)
        };

        document.getElementById("signalisation-name").textContent =
            `${signalisationCitizen.lastname} ${signalisationCitizen.firstname}`.trim();
        document.getElementById("signalisation-dob").textContent = signalisationCitizen.dateofbirth || "—";
        document.getElementById("signalisation-identifier").textContent = signalisationCitizen.identifier || "—";
        document.getElementById("signalisation-photo-url").value = "";
        document.getElementById("signalisation-photo").textContent = "AUCUNE PHOTO";
        signalisationMessage.textContent = "";
        signalisationPhoneChoice = null;
        signalisationEmpty.hidden = true;
        signalisationCard.hidden = false;

        const citizen = signalisationCitizen;
        const response = await post("getSignalisation", { identifier: citizen.identifier });
        if (citizen !== signalisationCitizen) return;
        if (response && response.success && response.signalisation && response.signalisation.photo_url) {
            const url = response.signalisation.photo_url;
            if (url.startsWith("lrppn:")) {
                // Copie d'une photo du téléphone, stockée par le LRPPN
                await loadStoredSignalisationPhoto(citizen);
                return;
            }
            document.getElementById("signalisation-photo-url").value = url;
            showSignalisationPhoto(url);
        }
    }

    async function loadStoredSignalisationPhoto(citizen) {
        document.getElementById("signalisation-photo").textContent = "CHARGEMENT…";
        const response = await post("getImage", { kind: "signalisation", ref: citizen.identifier });
        if (citizen !== signalisationCitizen || signalisationPhoneChoice) return;
        if (response && response.success && response.image) {
            showSignalisationPhoto(response.image);
        } else {
            document.getElementById("signalisation-photo").textContent = "IMAGE INACCESSIBLE";
        }
    }

    // Galerie du téléphone : les images arrivent une par une (data URL), gardées en cache
    // jusqu'à la fermeture du LRPPN pour ne pas les retélécharger à chaque ouverture.
    const phoneImageCache = new Map();
    let galleryRequestId = 0;

    function loadPhoneImage(media) {
        if (!phoneImageCache.has(media)) {
            const request = post("getImage", { kind: "phone", ref: media }).then(response => {
                if (response && response.success && response.image) return response.image;
                phoneImageCache.delete(media);
                return null;
            });
            phoneImageCache.set(media, request);
        }
        return phoneImageCache.get(media);
    }

    async function openSignalisationGallery() {
        if (!signalisationCitizen) {
            signalisationMessage.textContent = "SÉLECTIONNEZ UN CITOYEN.";
            return;
        }

        const requestId = ++galleryRequestId;
        signalisationGallery.innerHTML = '<div class="empty">CHARGEMENT DE LA GALERIE…</div>';
        signalisationGalleryMessage.textContent = "";
        signalisationGalleryModal.hidden = false;

        const response = await post("getPhoneGallery");
        if (requestId !== galleryRequestId || signalisationGalleryModal.hidden) return;

        if (!response || !response.success) {
            signalisationGallery.innerHTML = "";
            signalisationGalleryMessage.textContent = (response && response.message) || "GALERIE INDISPONIBLE";
            return;
        }

        const photos = Array.isArray(response.photos) ? response.photos : [];
        if (photos.length === 0) {
            signalisationGallery.innerHTML = '<div class="empty">AUCUNE PHOTO DANS VOTRE TÉLÉPHONE</div>';
            return;
        }

        signalisationGallery.innerHTML = "";
        const tiles = photos.map(photo => {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.className = "signalisation-gallery-item";
            tile.textContent = "CHARGEMENT…";
            tile.disabled = true;
            tile.title = photo.label || "";
            signalisationGallery.appendChild(tile);
            return { tile, photo };
        });

        // 3 téléchargements à la fois au maximum
        let next = 0;
        async function worker() {
            while (next < tiles.length) {
                const { tile, photo } = tiles[next++];
                const image = photo.media ? await loadPhoneImage(photo.media) : photo.url;
                if (requestId !== galleryRequestId) return;
                if (!image) {
                    tile.textContent = "IMAGE INACCESSIBLE";
                    continue;
                }
                const img = document.createElement("img");
                img.alt = "Photo du téléphone";
                img.onerror = () => {
                    tile.textContent = "IMAGE INACCESSIBLE";
                    tile.disabled = true;
                };
                img.src = image;
                tile.textContent = "";
                tile.appendChild(img);
                tile.disabled = false;
                tile.addEventListener("click", () => chooseGalleryPhoto(photo, image));
            }
        }
        await Promise.all([worker(), worker(), worker()]);
    }

    function closeSignalisationGallery() {
        galleryRequestId++;
        signalisationGalleryModal.hidden = true;
    }

    function chooseGalleryPhoto(photo, image) {
        closeSignalisationGallery();
        if (photo.media) {
            signalisationPhoneChoice = { media: photo.media };
            document.getElementById("signalisation-photo-url").value = "";
        } else {
            signalisationPhoneChoice = null;
            document.getElementById("signalisation-photo-url").value = photo.url;
        }
        showSignalisationPhoto(image);
        signalisationMessage.textContent = "PHOTO SÉLECTIONNÉE : CLIQUEZ SUR ENREGISTRER LA PHOTO.";
    }

    function showSignalisationPhoto(url) {
        const box = document.getElementById("signalisation-photo");
        box.innerHTML = "";

        const image = document.createElement("img");
        image.alt = "Photo de signalisation";
        image.src = url;
        image.onerror = () => {
            box.textContent = "IMAGE INACCESSIBLE";
            signalisationMessage.textContent = "IMPOSSIBLE D'AFFICHER CETTE IMAGE.";
        };
        box.appendChild(image);
    }

    async function saveSignalisationPhoto() {
        if (!signalisationCitizen) {
            signalisationMessage.textContent = "SÉLECTIONNEZ UN CITOYEN.";
            return;
        }

        const phoneChoice = signalisationPhoneChoice;
        const url = document.getElementById("signalisation-photo-url").value.trim();
        if (!phoneChoice && !/^https?:\/\/\S+$/i.test(url)) {
            signalisationMessage.textContent = "CHOISISSEZ UNE PHOTO DANS VOTRE GALERIE OU SAISISSEZ UN LIEN HTTP OU HTTPS VALIDE.";
            return;
        }

        signalisationMessage.textContent = "ENREGISTREMENT…";
        const response = await post("saveSignalisation", phoneChoice
            ? { identifier: signalisationCitizen.identifier, media: phoneChoice.media }
            : { identifier: signalisationCitizen.identifier, photoUrl: url });

        if (!response.success) {
            signalisationMessage.textContent = response.message || "ENREGISTREMENT IMPOSSIBLE";
            return;
        }

        signalisationPhoneChoice = null;
        // une photo du téléphone est déjà affichée (aperçu de la sélection)
        if (!phoneChoice) showSignalisationPhoto(url);
        signalisationMessage.textContent = "PHOTO ENREGISTRÉE.";
    }

    function activeGradeOptionsFor() {
        if (currentRole === "municipal") return municipalGradeOptions;
        if (["gendarmerie", "gendarme"].includes(String(currentJobName || "").toLocaleLowerCase("fr-FR"))) return gendarmerieGradeOptions;
        return gradeOptions;
    }

    function renderOfficerRows() {
        const activeGradeOptions = activeGradeOptionsFor();
        const grades = activeGradeOptions.map(([code]) => `<option value="${escapeHtml(code)}">${escapeHtml(code)}</option>`).join("");
        officersList.innerHTML = officers.map((officer, index) => `
            <div class="repeat-row" data-officer-index="${index}"><select class="control officer-grade">${grades}</select><input class="control officer-name" list="officer-suggestions" value="${escapeHtml(officer.name || "")}" placeholder="Prénom NOM"><button class="mini-remove remove-officer" type="button">×</button></div>`).join("");
        officersList.querySelectorAll("[data-officer-index]").forEach((row, index) => {
            const grade = row.querySelector(".officer-grade");
            const name = row.querySelector(".officer-name");
            grade.value = officers[index].grade || activeGradeOptions[0][0];
            grade.addEventListener("change", () => { officers[index].grade = grade.value; });
            name.addEventListener("input", () => { officers[index].name = name.value; searchOfficerSuggestions(name.value); });
            row.querySelector(".remove-officer").addEventListener("click", () => { officers.splice(index, 1); renderOfficerRows(); });
        });
    }

    function searchOfficerSuggestions(value) {
        clearTimeout(officerSearchTimer);
        if (String(value).trim().length < 2) return;
        officerSearchTimer = setTimeout(async () => {
            const response = await post("searchOfficers", { query: String(value).trim() });
            if (!response.success) return;
            officerDatalist.innerHTML = (response.results || []).map(row => `<option value="${escapeHtml(String(row.lastname || "").toLocaleUpperCase("fr-FR") + " " + formatFirstName(row.firstname))}"></option>`).join("");
        }, 250);
    }

    function renderObjectRows() {
        objectsList.innerHTML = seizedObjects.map((object, index) => `<div class="repeat-row object-row" data-object-index="${index}"><input class="control object-name" value="${escapeHtml(object)}" placeholder="DESCRIPTION DE L'OBJET SAISI"><button class="mini-remove remove-object" type="button">×</button></div>`).join("");
        objectsList.querySelectorAll("[data-object-index]").forEach((row, index) => {
            const input = row.querySelector(".object-name");
            input.addEventListener("input", () => { seizedObjects[index] = input.value; });
            row.querySelector(".remove-object").addEventListener("click", () => { seizedObjects.splice(index, 1); renderObjectRows(); });
        });
    }

    // Le tribunal doit statuer séparément sur chaque fait reproché dans la procédure -- pas un
    // verdict global unique. Plusieurs personnes distinctes peuvent être mises en cause dans une
    // même procédure (chaque PV a son propre subject_identifier) : un fait est donc identifié par
    // la PAIRE (personne, infraction), pas seulement par l'infraction -- sinon le verdict d'une
    // personne se retrouverait appliqué à tort à une autre au TAJ.
    function collectProcedureFacts() {
        const seen = new Set();
        const facts = [];
        ((currentData && currentData.pvs) || []).forEach(pv => {
            const infraction = String(pv.infraction || "").trim();
            const subjectIdentifier = String(pv.subject_identifier || "").trim();
            if (!infraction || !subjectIdentifier) return;
            const key = `${subjectIdentifier}::${infraction.toLocaleUpperCase("fr-FR")}`;
            if (seen.has(key)) return;
            seen.add(key);
            facts.push({ subjectIdentifier, subjectName: String(pv.subject_name || "AUTEUR NON RENSEIGNÉ").trim(), infraction });
        });
        if (!facts.length) {
            const fallback = String((currentData && currentData.procedure && currentData.procedure.infraction) || "").trim();
            facts.push({
                subjectIdentifier: String((currentData && currentData.procedure && currentData.procedure.primary_subject_identifier) || "").trim(),
                subjectName: String((currentData && currentData.procedure && currentData.procedure.primary_subject_name) || "AUTEUR NON RENSEIGNÉ").trim(),
                infraction: fallback || "INFRACTION NON PRÉCISÉE"
            });
        }
        return facts;
    }

    function newJudgmentFact(base) {
        return {
            subjectIdentifier: base.subjectIdentifier, subjectName: base.subjectName, infraction: base.infraction,
            verdict: "CONDAMNATION",
            prison: "NON", prisonSursis: "NON", prisonDureeFerme: "", prisonDureeSursis: "",
            amende: "NON", amendeSursis: "NON", amendeMontantFerme: "", amendeMontantSursis: "",
            peineComplementaire: "", controleJudiciaire: "NON", interdictions: []
        };
    }

    function renderJudgmentFacts() {
        const container = document.getElementById("judgment-facts-list");
        container.innerHTML = judgmentFacts.map((fact, index) => `
            <div class="form-section" data-fact-index="${index}">
                <div class="form-grid">
                    <div><h3 class="form-section-title">FAIT ${index + 1}</h3></div>
                    <div style="text-align:right;"><button class="btn danger fact-remove" type="button">SUPPRIMER CE FAIT</button></div>
                </div>
                <div class="form-grid">
                    <div><label class="field-label">PERSONNE CONCERNÉE</label>
                        <input class="control fact-field" data-field="subjectName" maxlength="110" placeholder="NOM Prénom">
                    </div>
                    <div><label class="field-label">INFRACTION</label>
                        <input class="control fact-field" data-field="infraction" maxlength="180" placeholder="EX : VOL AGGRAVÉ">
                    </div>
                </div>
                <label class="field-label">VERDICT</label>
                <select class="control fact-field" data-field="verdict">
                    <option value="CONDAMNATION">CONDAMNATION</option>
                    <option value="RELAXE">RELAXE</option>
                    <option value="SANS_SUITE">SANS SUITE</option>
                </select>
                <div ${fact.verdict !== "CONDAMNATION" ? "hidden" : ""}>
                    <div class="form-grid">
                        <div><label class="field-label">PEINE D'EMPRISONNEMENT</label>
                            <select class="control fact-field" data-field="prison"><option value="NON">NON</option><option value="OUI">OUI</option></select>
                        </div>
                    </div>
                    <div ${fact.prison !== "OUI" ? "hidden" : ""}>
                        <div class="form-grid">
                            <div><label class="field-label">AVEC SURSIS (PARTIEL OU TOTAL)</label>
                                <select class="control fact-field" data-field="prisonSursis"><option value="NON">NON</option><option value="OUI">OUI</option></select>
                            </div>
                            <div><label class="field-label">DURÉE FERME</label>
                                <input class="control fact-field" data-field="prisonDureeFerme" maxlength="60" placeholder="EX : 6 MOIS, 2 ANS..." value="${escapeHtml(fact.prisonDureeFerme)}">
                            </div>
                        </div>
                        <div ${fact.prisonSursis !== "OUI" ? "hidden" : ""}>
                            <div class="form-grid">
                                <div class="wide"><label class="field-label">DURÉE AVEC SURSIS</label>
                                    <input class="control fact-field" data-field="prisonDureeSursis" maxlength="60" placeholder="EX : 3 MOIS..." value="${escapeHtml(fact.prisonDureeSursis)}">
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="form-grid">
                        <div><label class="field-label">PEINE D'AMENDE</label>
                            <select class="control fact-field" data-field="amende"><option value="NON">NON</option><option value="OUI">OUI</option></select>
                        </div>
                    </div>
                    <div ${fact.amende !== "OUI" ? "hidden" : ""}>
                        <div class="form-grid">
                            <div><label class="field-label">AVEC SURSIS (PARTIEL OU TOTAL)</label>
                                <select class="control fact-field" data-field="amendeSursis"><option value="NON">NON</option><option value="OUI">OUI</option></select>
                            </div>
                            <div><label class="field-label">MONTANT FERME (€)</label>
                                <input class="control fact-field" data-field="amendeMontantFerme" type="number" min="0" step="1" value="${escapeHtml(fact.amendeMontantFerme)}">
                            </div>
                        </div>
                        <div ${fact.amendeSursis !== "OUI" ? "hidden" : ""}>
                            <div class="form-grid">
                                <div class="wide"><label class="field-label">MONTANT AVEC SURSIS (€)</label>
                                    <input class="control fact-field" data-field="amendeMontantSursis" type="number" min="0" step="1" value="${escapeHtml(fact.amendeMontantSursis)}">
                                </div>
                            </div>
                        </div>
                    </div>

                    <label class="field-label">PEINE(S) COMPLÉMENTAIRE(S)</label>
                    <textarea class="control fact-field" data-field="peineComplementaire" maxlength="4000" placeholder="DÉTAILLEZ LES PEINES COMPLÉMENTAIRES (INTERDICTION D'EXERCER, RETRAIT DE PERMIS, TIG, ETC.)">${escapeHtml(fact.peineComplementaire)}</textarea>

                    <label class="field-label">CONTRÔLE JUDICIAIRE</label>
                    <select class="control fact-field" data-field="controleJudiciaire"><option value="NON">NON</option><option value="OUI">OUI</option></select>

                    <div ${fact.controleJudiciaire !== "OUI" ? "hidden" : ""}>
                        <label class="field-label">INTERDICTIONS / OBLIGATIONS DU CONTRÔLE JUDICIAIRE</label>
                        <div class="repeat-list">
                            ${fact.interdictions.map((item, itemIndex) => `<div class="repeat-row" data-interdiction-index="${itemIndex}"><input class="control fact-interdiction-value" value="${escapeHtml(item)}" placeholder="EX : INTERDICTION DE PARAÎTRE, DE CONTACTER LA VICTIME..."><button class="mini-remove fact-remove-interdiction" type="button">×</button></div>`).join("")}
                        </div>
                        <button class="btn fact-add-interdiction" type="button">AJOUTER UNE INTERDICTION +</button>
                    </div>
                </div>
            </div>
        `).join("");

        container.querySelectorAll("[data-fact-index]").forEach(card => {
            const fact = judgmentFacts[Number(card.dataset.factIndex)];
            card.querySelectorAll("[data-field]").forEach(field => { field.value = fact[field.dataset.field]; });
        });
    }

    function handleJudgmentFactChange(event) {
        const card = event.target.closest("[data-fact-index]");
        if (!card) return;
        const fact = judgmentFacts[Number(card.dataset.factIndex)];
        const field = event.target.dataset.field;
        if (field) {
            fact[field] = event.target.value;
            if (["verdict", "prison", "prisonSursis", "amende", "amendeSursis", "controleJudiciaire"].includes(field)) renderJudgmentFacts();
            return;
        }
        if (event.target.classList.contains("fact-interdiction-value")) {
            const row = event.target.closest("[data-interdiction-index]");
            fact.interdictions[Number(row.dataset.interdictionIndex)] = event.target.value;
        }
    }

    function handleJudgmentFactClick(event) {
        const card = event.target.closest("[data-fact-index]");
        if (!card) return;
        const index = Number(card.dataset.factIndex);
        const fact = judgmentFacts[index];
        if (event.target.closest(".fact-remove")) {
            judgmentFacts.splice(index, 1);
            renderJudgmentFacts();
            return;
        }
        if (event.target.closest(".fact-add-interdiction")) {
            fact.interdictions.push("");
            renderJudgmentFacts();
            return;
        }
        const removeButton = event.target.closest(".fact-remove-interdiction");
        if (removeButton) {
            const row = event.target.closest("[data-interdiction-index]");
            fact.interdictions.splice(Number(row.dataset.interdictionIndex), 1);
            renderJudgmentFacts();
        }
    }

    function generateJudgmentText(facts) {
        const blocks = facts.map((data, index) => {
            const subject = data.subjectName || "l'intéressé(e)";
            const lines = [`SUR LE FAIT N°${index + 1} -- ${subject} (${data.infraction}) :`];
            if (data.verdict === "RELAXE") {
                lines.push(`Relaxe ${subject} des fins de la poursuite pour ce fait, celui-ci n'étant pas établi ou ne pouvant lui être imputé.`);
            } else if (data.verdict === "SANS_SUITE") {
                lines.push("Prononce un classement sans suite pour ce fait.");
            } else {
                lines.push(`Déclare ${subject} coupable de ce fait et prononce condamnation.`);
                if (data.prison === "OUI") {
                    const ferme = data.prisonDureeFerme || "durée à préciser";
                    lines.push(data.prisonSursis === "OUI"
                        ? `Condamne ${subject} à une peine d'emprisonnement de ${ferme} ferme${data.prisonDureeSursis ? `, assortie de ${data.prisonDureeSursis} avec sursis` : ""}.`
                        : `Condamne ${subject} à une peine d'emprisonnement de ${ferme}, ferme.`);
                }
                if (data.amende === "OUI") {
                    const ferme = data.amendeMontantFerme ? `${data.amendeMontantFerme} €` : "montant à préciser";
                    lines.push(data.amendeSursis === "OUI"
                        ? `Condamne ${subject} au paiement d'une amende de ${ferme} ferme${data.amendeMontantSursis ? `, assortie de ${data.amendeMontantSursis} € avec sursis` : ""}.`
                        : `Condamne ${subject} au paiement d'une amende de ${ferme}, ferme.`);
                }
                if (data.peineComplementaire) {
                    lines.push(`Prononce les peines complémentaires suivantes : ${data.peineComplementaire}.`);
                }
                if (data.controleJudiciaire === "OUI") {
                    const list = data.interdictions.length ? data.interdictions.map((item, itemIndex) => `${itemIndex + 1}. ${item}`).join("\n") : "Aucune obligation précisée.";
                    lines.push(`Ordonne le placement de ${subject} sous contrôle judiciaire, assorti des obligations et interdictions suivantes :\n${list}`);
                }
            }
            return lines.join("\n");
        });
        return `Le tribunal, après en avoir délibéré, statue comme suit :\n----------\n${blocks.join("\n\n----------\n")}`;
    }

    function renderFriskObjectRows() {
        friskObjectsList.innerHTML = friskObjects.map((item, index) => `
            <div class="repeat-row frisk-object-row" data-frisk-index="${index}">
                <input class="control frisk-object-location" value="${escapeHtml(item.location || "")}" placeholder="LOCALISATION (EX: POCHE AVANT DROITE)">
                <input class="control frisk-object-name" value="${escapeHtml(item.object || "")}" placeholder="DESCRIPTION DE L'OBJET">
                <select class="control frisk-object-declaration">
                    <option value="APPARTIENT">"M'APPARTIENT"</option>
                    <option value="NAPPARTIENT">"NE M'APPARTIENT PAS"</option>
                </select>
                <button class="mini-remove remove-frisk-object" type="button">×</button>
            </div>`).join("");
        friskObjectsList.querySelectorAll("[data-frisk-index]").forEach((row, index) => {
            const locationInput = row.querySelector(".frisk-object-location");
            const nameInput = row.querySelector(".frisk-object-name");
            const declarationSelect = row.querySelector(".frisk-object-declaration");
            declarationSelect.value = friskObjects[index].declaration || "APPARTIENT";
            locationInput.addEventListener("input", () => { friskObjects[index].location = locationInput.value; });
            nameInput.addEventListener("input", () => { friskObjects[index].object = nameInput.value; });
            declarationSelect.addEventListener("change", () => { friskObjects[index].declaration = declarationSelect.value; });
            row.querySelector(".remove-frisk-object").addEventListener("click", () => { friskObjects.splice(index, 1); renderFriskObjectRows(); });
        });
    }

    function renderDecouverteRows() {
        perquisitionDecouvertesList.innerHTML = perquisitionDecouvertes.map((item, index) => `
            <div class="repeat-row perquisition-decouverte-row" data-decouverte-index="${index}">
                <input class="control perquisition-decouverte-description" value="${escapeHtml(item.description || "")}" placeholder="DÉCOUVERTE (OBJET ET PIÈCE)">
                <select class="control perquisition-decouverte-declaration">
                    <option value="APPARTIENT">"M'APPARTIENT"</option>
                    <option value="NAPPARTIENT">"NE M'APPARTIENT PAS"</option>
                </select>
                <button class="mini-remove remove-perquisition-decouverte" type="button">×</button>
            </div>`).join("");
        perquisitionDecouvertesList.querySelectorAll("[data-decouverte-index]").forEach((row, index) => {
            const descriptionInput = row.querySelector(".perquisition-decouverte-description");
            const declarationSelect = row.querySelector(".perquisition-decouverte-declaration");
            declarationSelect.value = perquisitionDecouvertes[index].declaration || "APPARTIENT";
            descriptionInput.addEventListener("input", () => { perquisitionDecouvertes[index].description = descriptionInput.value; });
            declarationSelect.addEventListener("change", () => { perquisitionDecouvertes[index].declaration = declarationSelect.value; });
            row.querySelector(".remove-perquisition-decouverte").addEventListener("click", () => { perquisitionDecouvertes.splice(index, 1); renderDecouverteRows(); });
        });
    }

    function selectCitizen(row) {
        selectedCitizen = {
            identifier: row.identifier,
            firstname: formatFirstName(row.firstname),
            lastname: String(row.lastname || "").toLocaleUpperCase("fr-FR"),
            dateofbirth: formatDate(row.dateofbirth, false),
            phone: row.phone_number || ""
        };
        selectedCitizen.fullname = `${selectedCitizen.lastname} ${selectedCitizen.firstname}`.trim();
        document.getElementById("subject-identifier").value = selectedCitizen.identifier;
        document.getElementById("selected-citizen").textContent = `${selectedCitizen.fullname} - NÉ(E) LE ${selectedCitizen.dateofbirth}`;
        citizenSearch.value = selectedCitizen.fullname;
        citizenResults.hidden = true;
        updatePreviewHeaders();
    }

    async function searchCitizens() {
        const value = citizenSearch.value.trim();
        if (value.length < 2) { citizenResults.hidden = true; return; }
        const response = await post("searchCitizens", { query: value });
        if (!response.success || !response.results || response.results.length === 0) {
            citizenResults.innerHTML = '<div class="lookup-result">AUCUNE IDENTITÉ</div>';
            citizenResults.hidden = false;
            return;
        }
        citizenResults.innerHTML = response.results.map((row, index) => `<button class="lookup-result" type="button" data-citizen-index="${index}">${escapeHtml(String(row.lastname || "").toLocaleUpperCase("fr-FR"))} ${escapeHtml(formatFirstName(row.firstname))} - ${formatDate(row.dateofbirth, false)}</button>`).join("");
        citizenResults.hidden = false;
        citizenResults.querySelectorAll("[data-citizen-index]").forEach(button => button.addEventListener("click", () => selectCitizen(response.results[Number(button.dataset.citizenIndex)])));
    }

    function clearSignature() {
        signatureCtx.clearRect(0, 0, signatureCanvas.width, signatureCanvas.height);
        currentSignature = "";
    }

    function loadSignature(dataUrl) {
        clearSignature();
        if (!dataUrl) return;
        const image = new Image();
        image.onload = () => { signatureCtx.drawImage(image, 0, 0); };
        image.src = dataUrl;
        currentSignature = dataUrl;
    }

    function signaturePos(event) {
        const rect = signatureCanvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    signatureCanvas.addEventListener("mousedown", event => {
        isSigning = true;
        const pos = signaturePos(event);
        signatureCtx.beginPath();
        signatureCtx.moveTo(pos.x, pos.y);
    });
    signatureCanvas.addEventListener("mousemove", event => {
        if (!isSigning) return;
        const pos = signaturePos(event);
        signatureCtx.strokeStyle = "#1f2937";
        signatureCtx.lineWidth = 2;
        signatureCtx.lineCap = "round";
        signatureCtx.lineTo(pos.x, pos.y);
        signatureCtx.stroke();
    });
    ["mouseup", "mouseleave"].forEach(evt => signatureCanvas.addEventListener(evt, () => {
        if (!isSigning) return;
        isSigning = false;
        currentSignature = signatureCanvas.toDataURL("image/png");
    }));
    document.getElementById("signature-clear").addEventListener("click", clearSignature);

    function clearJudgmentSignature() {
        judgmentSignatureCtx.clearRect(0, 0, judgmentSignatureCanvas.width, judgmentSignatureCanvas.height);
        currentJudgmentSignature = "";
    }

    function judgmentSignaturePos(event) {
        const rect = judgmentSignatureCanvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    judgmentSignatureCanvas.addEventListener("mousedown", event => {
        isJudgmentSigning = true;
        const pos = judgmentSignaturePos(event);
        judgmentSignatureCtx.beginPath();
        judgmentSignatureCtx.moveTo(pos.x, pos.y);
    });
    judgmentSignatureCanvas.addEventListener("mousemove", event => {
        if (!isJudgmentSigning) return;
        const pos = judgmentSignaturePos(event);
        judgmentSignatureCtx.strokeStyle = "#1f2937";
        judgmentSignatureCtx.lineWidth = 2;
        judgmentSignatureCtx.lineCap = "round";
        judgmentSignatureCtx.lineTo(pos.x, pos.y);
        judgmentSignatureCtx.stroke();
    });
    ["mouseup", "mouseleave"].forEach(evt => judgmentSignatureCanvas.addEventListener(evt, () => {
        if (!isJudgmentSigning) return;
        isJudgmentSigning = false;
        currentJudgmentSignature = judgmentSignatureCanvas.toDataURL("image/png");
    }));
    document.getElementById("judgment-signature-clear").addEventListener("click", clearJudgmentSignature);

    // PLAINTE premier acte (ouvre la procédure, mode "create") : rend compte à un chef de
    // service ("Agissant en flagrant délit/préliminaire..."). PLAINTE ajoutée à une procédure
    // déjà ouverte (mode "add", ex. suite d'une interpellation en flagrance) : agit sous le
    // contrôle d'un OPJ et "poursuit" l'enquête déjà en cours. En édition, on se base sur le
    // type réel du PV (SAISINE = premier acte) plutôt que sur draftMode.
    function isPlainteOuverture() {
        if (draftMode === "edit") return !!(editingPv && editingPv.type === "SAISINE");
        return draftMode !== "add";
    }

    function showTemplateFields() {
        const kind = draftKind.value;
        document.getElementById("interpellation-fields").hidden = kind !== "INTERPELLATION";
        document.getElementById("gav-fields").hidden = kind !== "GARDE_A_VUE";
        document.getElementById("mad-fields").hidden = kind !== "RAPPORT_MAD";
        document.getElementById("plainte-fields").hidden = kind !== "PLAINTE";
        document.getElementById("renseignement-fields").hidden = kind !== "RENSEIGNEMENT";
        document.getElementById("audition-fields").hidden = kind !== "AUDITION";
        document.getElementById("rapport-fields").hidden = kind !== "RAPPORT";
        document.getElementById("constatation-fields").hidden = kind !== "CONSTATATION";
        document.getElementById("requisition-fields").hidden = kind !== "REQUISITION";
        document.getElementById("perquisition-fields").hidden = kind !== "PERQUISITION";
        document.getElementById("assistants-fields").hidden = kind === "PLAINTE";
        document.getElementById("chef-service-fields").hidden = !(kind === "INTERPELLATION" || kind === "PLAINTE");
        const identity = identitySections[kind] || identitySections.INTERPELLATION;
        document.getElementById("identite-title").textContent = identity.title;
        if (!selectedCitizen) document.getElementById("selected-citizen").textContent = identity.placeholder;
        if (kind === "INTERPELLATION") { toggleMissionFields(); toggleFriskFields(); }
        if (kind === "PERQUISITION") toggleDecouverteFields();
    }

    function toggleMissionFields() {
        const isCic = document.getElementById("mission-type").value === "CIC";
        document.getElementById("cic-fields").hidden = !isCic;
        document.getElementById("patrouille-fields").hidden = isCic;
    }

    function toggleFriskFields() {
        document.getElementById("frisk-object-fields").hidden = document.getElementById("frisk-result").value !== "OBJET";
    }

    function toggleDecouverteFields() {
        document.getElementById("perquisition-decouverte-fields").hidden = document.getElementById("perquisition-decouverte").value !== "OUI";
    }

    function toggleFprFields() {
        document.getElementById("fpr-motif-fields").hidden = document.getElementById("fpr-mention").value !== "OUI";
    }

    function availableKinds(mode, pv) {
        if (mode === "edit" && pv) return [pv.document_kind || pv.type];
        if (currentRole === "municipal") {
            // La PM ouvre un dossier par un rapport de MAD ou un rapport simple -- ensuite, en
            // suite de dossier, elle a les mêmes prérogatives que la police nationale (garde à vue
            // comprise), mais toujours sous forme de rapport, jamais de procès-verbal.
            if (mode === "create") return ["RAPPORT_MAD", "RAPPORT", "RENSEIGNEMENT", "CONSTATATION"];
            // Pas de plainte en PM : le plaignant doit obligatoirement se présenter à la police
            // nationale ou à la gendarmerie. Pas de perquisition en initiative non plus : uniquement
            // en suite de dossier, comme pour la police nationale et la gendarmerie.
            return ["INTERPELLATION", "GARDE_A_VUE", "RENSEIGNEMENT", "AUDITION", "RAPPORT", "CONSTATATION", "REQUISITION", "PERQUISITION"];
        }
        // Un dossier ne peut être OUVERT que par une de ces 4 natures -- les autres (garde à vue,
        // audition, réquisition...) ne s'ajoutent qu'en suite de dossier une fois ouvert.
        // Pas de RAPPORT simple pour la police/gendarmerie -- réservé à la PM.
        if (mode === "create") return ["INTERPELLATION", "RENSEIGNEMENT", "PLAINTE", "CONSTATATION"];
        return ["INTERPELLATION", "GARDE_A_VUE", "PLAINTE", "RENSEIGNEMENT", "AUDITION", "CONSTATATION", "REQUISITION", "PERQUISITION"];
    }

    function resetDraftFields() {
        selectedCitizen = null;
        officers = [];
        seizedObjects = [];
        friskObjects = [];
        document.getElementById("subject-identifier").value = "";
        document.getElementById("selected-citizen").textContent = "AUCUN AUTEUR SÉLECTIONNÉ";
        citizenSearch.value = "";
        citizenResults.hidden = true;
["draft-infraction", "draft-employment", "draft-phone", "draft-location", "after-interpellation", "deciding-opj", "custody-objectives", "mad-reason", "mad-report", "vehicle-indicatif", "mission-location", "individual-signalement", "individual-behavior", "cic-mission", "cic-constat", "presentation-opj", "plainte-lieu-faits", "plainte-auteur", "plainte-recit", "plainte-prejudice", "renseignement-contenu", "renseignement-suites", "audition-qr", "audition-observations", "rapport-destinataire", "rapport-objet", "rapport-corps", "constatation-objet", "constatation-description", "constatation-mesures", "requisition-organisme", "requisition-objet", "perquisition-heure-fin"].forEach(id => { document.getElementById(id).value = ""; });
        document.getElementById("chef-patrouille").value = defaultChefPatrouille();
        document.getElementById("draft-date").value = todayIso();
        document.getElementById("draft-time").value = currentTime();
        document.getElementById("plainte-date-faits").value = todayIso();
        document.getElementById("plainte-heure-faits").value = currentTime();
        document.getElementById("arrest-time").value = currentTime();
        document.getElementById("transport-time").value = currentTime();
        document.getElementById("presentation-time").value = currentTime();
        document.getElementById("fpr-mention").value = "NON";
        document.getElementById("fpr-motif").value = "";
        document.getElementById("identity-mode").value = "VERBALE";
        document.getElementById("transport-menotte").value = "NON";
        document.getElementById("custody-date").value = todayIso();
        document.getElementById("custody-time").value = currentTime();
        document.getElementById("understood-language").value = "FRANÇAIS";
        document.getElementById("draft-quality").value = "APJ";
        document.getElementById("handcuffing").value = "NON";
        document.getElementById("inquiry-framework").value = "FLAGRANCE";
        document.getElementById("plainte-framework").value = "PRELIMINAIRE";
        document.getElementById("mission-type").value = "PATROUILLE";
        document.getElementById("frisk-result").value = "AUCUN";
        document.getElementById("renseignement-source").value = "ANONYME";
        document.getElementById("audition-qualite").value = "TEMOIN";
        document.getElementById("audition-cadre").value = "LIBRE";
        document.getElementById("rapport-destinataire").value = defaultRapportDestinataire();
        document.getElementById("requisition-fondement").value = "ART_60_1";
        document.getElementById("requisition-delai").value = "DANS LES MEILLEURS DÉLAIS";
        document.getElementById("perquisition-framework").value = "FLAGRANCE";
        document.getElementById("perquisition-decouverte").value = "NON";
        perquisitionDecouvertes = [];
        toggleMissionFields();
        toggleFriskFields();
        toggleFprFields();
        toggleDecouverteFields();
        clearSignature();
        draftPreview.textContent = ("").replace(/\s*---/g, "\n---").replace(/^\n/, "");
        renderOfficerRows();
        renderObjectRows();
        renderFriskObjectRows();
        renderDecouverteRows();
    }

    function restoreDraft(pv) {
        const data = parseStructured(pv.structured_data);
        selectedCitizen = { identifier: pv.subject_identifier || "", fullname: pv.subject_name || "", firstname: data.subjectFirstName || "", lastname: data.subjectLastName || "", dateofbirth: formatDate(pv.subject_dob, false), phone: data.phone || "" };
        document.getElementById("subject-identifier").value = selectedCitizen.identifier;
        citizenSearch.value = selectedCitizen.fullname;
        document.getElementById("selected-citizen").textContent = `${selectedCitizen.fullname} - NÉ(E) LE ${selectedCitizen.dateofbirth}`;
        const values = {
            "draft-infraction": pv.infraction || data.infraction || "", "draft-employment": data.employment || "", "draft-phone": data.phone || "", "draft-location": data.location || "",
            "after-interpellation": data.afterInterpellation || "", "deciding-opj": data.decidingOpj || "",
            "custody-objectives": data.custodyObjectives || "", "mad-reason": data.madReason || "", "mad-report": data.madReport || "",
            "chef-patrouille": data.chefPatrouille || defaultChefPatrouille(), "vehicle-indicatif": data.vehicleIndicatif || "", "mission-location": data.missionLocation || "",
            "individual-signalement": data.individualSignalement || "", "individual-behavior": data.individualBehavior || "",
            "cic-mission": data.cicMission || "", "cic-constat": data.cicConstat || "",
            "presentation-opj": data.presentationOpj || "",
            "plainte-framework": data.plainteFramework || "PRELIMINAIRE", "plainte-date-faits": data.plainteDateFaits || "", "plainte-heure-faits": data.plainteHeureFaits || "", "plainte-lieu-faits": data.plainteLieuFaits || "",
            "plainte-auteur": data.plainteAuteur || "", "plainte-recit": data.plainteRecit || "", "plainte-prejudice": data.plaintePrejudice || "",
            "renseignement-contenu": data.renseignementContenu || "", "renseignement-suites": data.renseignementSuites || "",
            "audition-qr": data.auditionQr || "", "audition-observations": data.auditionObservations || "",
            "rapport-destinataire": data.rapportDestinataire || defaultRapportDestinataire(), "rapport-objet": data.rapportObjet || "", "rapport-corps": data.rapportCorps || "",
            "constatation-objet": data.constatationObjet || "", "constatation-description": data.constatationDescription || "", "constatation-mesures": data.constatationMesures || "",
            "requisition-organisme": data.requisitionOrganisme || "", "requisition-objet": data.requisitionObjet || "", "requisition-delai": data.requisitionDelai || "DANS LES MEILLEURS DÉLAIS",
            "perquisition-heure-fin": data.perquisitionHeureFin || ""
        };
        Object.entries(values).forEach(([id, value]) => { document.getElementById(id).value = value; });
        document.getElementById("renseignement-source").value = data.renseignementSource || "ANONYME";
        document.getElementById("audition-qualite").value = data.auditionQualite || "TEMOIN";
        document.getElementById("audition-cadre").value = data.auditionCadre || "LIBRE";
        document.getElementById("requisition-fondement").value = data.requisitionFondement || "ART_60_1";
        document.getElementById("identity-mode").value = data.identityMode || "VERBALE";
        document.getElementById("transport-menotte").value = data.transportMenotte || "NON";
        document.getElementById("draft-quality").value = data.quality || "APJ";
        document.getElementById("draft-date").value = data.date || todayIso();
        document.getElementById("draft-time").value = data.time || currentTime();
        document.getElementById("arrest-time").value = data.arrestTime || currentTime();
        document.getElementById("transport-time").value = data.transportTime || currentTime();
        document.getElementById("presentation-time").value = data.presentationTime || currentTime();
        document.getElementById("fpr-mention").value = data.fprMention || "NON";
        document.getElementById("fpr-motif").value = data.fprMotif || "";
        document.getElementById("handcuffing").value = data.handcuffing || "NON";
        document.getElementById("inquiry-framework").value = data.inquiryFramework || "FLAGRANCE";
        document.getElementById("custody-date").value = data.custodyDate || todayIso();
        document.getElementById("custody-time").value = data.custodyTime || currentTime();
        document.getElementById("understood-language").value = data.language || "FRANÇAIS";
        document.getElementById("mission-type").value = data.missionType || "PATROUILLE";
        document.getElementById("frisk-result").value = data.friskResult || "AUCUN";
        document.getElementById("perquisition-framework").value = data.perquisitionFramework || "FLAGRANCE";
        document.getElementById("perquisition-decouverte").value = data.perquisitionDecouverte || "NON";
        toggleMissionFields();
        toggleFriskFields();
        toggleFprFields();
        toggleDecouverteFields();
        loadSignature(data.signature || "");
        officers = Array.isArray(data.officers) ? data.officers : [];
        seizedObjects = Array.isArray(data.objects) ? data.objects : [];
        friskObjects = Array.isArray(data.friskObjects) ? data.friskObjects : [];
        perquisitionDecouvertes = Array.isArray(data.perquisitionDecouvertes) ? data.perquisitionDecouvertes : [];
        renderOfficerRows();
        renderObjectRows();
        renderFriskObjectRows();
        renderDecouverteRows();
        draftPreview.textContent = pv.content || "";
    }

    function openDraft(mode, pv, forcedKind) {
        if ((mode === "add" || mode === "edit") && currentData && currentData.procedure
            && currentData.procedure.created_by_service === "C.R.I. - DÉPÔT DE PLAINTE EN LIGNE") {
            searchMessage.textContent = "CE DOSSIER PROVIENT D'UN DÉPÔT DE PLAINTE EN LIGNE : NON MODIFIABLE DEPUIS RÉDACTION PJ, LA MODIFICATION SE FAIT DEPUIS GESTION PLAINTES.";
            return;
        }

        draftMode = mode;
        editingPv = pv || null;
        resetDraftFields();
        const kinds = forcedKind ? [forcedKind] : availableKinds(mode, pv);
        draftKind.innerHTML = kinds.map(kind => `<option value="${escapeHtml(kind)}">${escapeHtml(labelFor(kind))}</option>`).join("");
        draftKind.disabled = mode === "edit" || kinds.length === 1;
        const authorService = mode === "edit" && pv ? pv.author_service : currentUser.service;
        const isMunicipalDoc = authorService === "POLICE MUNICIPALE";
        const isGendarmerieDoc = authorService === "GENDARMERIE NATIONALE";
        document.getElementById("pv-republic").innerHTML = letterheadFor(authorService);
        document.getElementById("pv-paper-title").textContent = paperTitleFor(authorService);
        const qualitySelect = document.getElementById("draft-quality");
        qualitySelect.innerHTML = qualityOptionsFor(isMunicipalDoc).map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join("");
        qualitySelect.value = isMunicipalDoc ? "APJA" : "APJ";
        document.getElementById("add-officer").textContent = isGendarmerieDoc ? "AJOUTER UN MILITAIRE +" : "AJOUTER UN FONCTIONNAIRE +";
        document.getElementById("signature-label").textContent = isGendarmerieDoc ? "SIGNATURE DU MILITAIRE" : "SIGNATURE DU FONCTIONNAIRE";
        document.getElementById("cic-option").textContent = isGendarmerieDoc ? "RÉQUISITION DU CORG" : "RÉQUISITION DU C.I.C.";
        document.getElementById("cic-mission-label").textContent = isGendarmerieDoc ? "MISSION CONFIÉE PAR LE CORG" : "MISSION CONFIÉE PAR LE C.I.C.";
        document.getElementById("draft-modal-title").textContent = mode === "create"
            ? (forcedKind === "PLAINTE" ? "CRÉATION DOSSIER INITIATIVE - DÉPÔT DE PLAINTE" : "CRÉATION DOSSIER INITIATIVE - RÉDACTION DE LA SAISINE")
            : mode === "edit" ? `MODIFICATION DU ${pv.pv_number}` : "AJOUT D'UN PROCÈS-VERBAL À LA PROCÉDURE";
        document.getElementById("draft-save").textContent = mode === "create" ? "CRÉER LA PROCÉDURE" : "ENREGISTRER LE PV";
        document.getElementById("draft-quick-open").hidden = mode !== "create";
        document.getElementById("draft-message").textContent = "";
        document.getElementById("automatic-officer").textContent = `${currentUser.grade} ${currentUser.name} - ${currentUser.service}`;
        if (mode === "create") {
            document.getElementById("preview-number").textContent = "PV/CHARGEMENT/01";
            post("getNextProcedureNumber", {}).then(response => {
                if (response && response.success && response.pvNumber) {
                    document.getElementById("preview-number").textContent = `PV/${response.pvNumber}`;
                }
            });
        } else if (editingPv) {
            document.getElementById("preview-number").textContent = `PV/${editingPv.pv_number}`;
        } else {
            const nextPvSequence = String(((currentData && currentData.pvs) ? currentData.pvs.length : 0) + 1).padStart(2, "0");
            document.getElementById("preview-number").textContent = `PV/${currentData.procedure.procedure_number}/${nextPvSequence}`;
        }
        if (mode === "edit" && pv) restoreDraft(pv);
        showTemplateFields();
        updatePreviewHeaders();
        draftModal.hidden = false;
    }

    function closeDraft() { draftModal.hidden = true; }

    function collectStructured() {
        return {
            subjectFirstName: selectedCitizen && selectedCitizen.firstname || "", subjectLastName: selectedCitizen && selectedCitizen.lastname || "",
            infraction: document.getElementById("draft-infraction").value.trim(), employment: document.getElementById("draft-employment").value.trim(), phone: document.getElementById("draft-phone").value.trim(),
            quality: document.getElementById("draft-quality").value, date: document.getElementById("draft-date").value, time: document.getElementById("draft-time").value, location: document.getElementById("draft-location").value.trim(),
            officers: officers.filter(row => row.name && row.name.trim()).map(row => ({ grade: row.grade, name: row.name.trim() })),
            afterInterpellation: document.getElementById("after-interpellation").value.trim(), arrestTime: document.getElementById("arrest-time").value, handcuffing: document.getElementById("handcuffing").value,
            identityMode: document.getElementById("identity-mode").value, transportMenotte: document.getElementById("transport-menotte").value,
            inquiryFramework: document.getElementById("inquiry-framework").value, decidingOpj: document.getElementById("deciding-opj").value.trim(), custodyDate: document.getElementById("custody-date").value, custodyTime: document.getElementById("custody-time").value,
            language: document.getElementById("understood-language").value.trim(), custodyObjectives: document.getElementById("custody-objectives").value.trim(),
            madReason: document.getElementById("mad-reason").value.trim(), madReport: document.getElementById("mad-report").value.trim(), objects: seizedObjects.map(value => value.trim()).filter(Boolean),
            chefPatrouille: document.getElementById("chef-patrouille").value.trim(), vehicleIndicatif: document.getElementById("vehicle-indicatif").value.trim(), missionLocation: document.getElementById("mission-location").value.trim(),
            missionType: document.getElementById("mission-type").value, individualSignalement: document.getElementById("individual-signalement").value.trim(), individualBehavior: document.getElementById("individual-behavior").value.trim(),
            cicMission: document.getElementById("cic-mission").value.trim(), transportTime: document.getElementById("transport-time").value, cicConstat: document.getElementById("cic-constat").value.trim(),
            friskResult: document.getElementById("frisk-result").value, friskObjects: friskObjects.filter(item => item.object && item.object.trim()).map(item => ({ location: (item.location || "").trim(), object: item.object.trim(), declaration: item.declaration || "APPARTIENT" })),
            presentationTime: document.getElementById("presentation-time").value, presentationOpj: document.getElementById("presentation-opj").value.trim(), fprMention: document.getElementById("fpr-mention").value, fprMotif: document.getElementById("fpr-motif").value.trim(),
            plainteFramework: document.getElementById("plainte-framework").value, plainteDateFaits: document.getElementById("plainte-date-faits").value, plainteHeureFaits: document.getElementById("plainte-heure-faits").value, plainteLieuFaits: document.getElementById("plainte-lieu-faits").value.trim(), plainteAuteur: document.getElementById("plainte-auteur").value.trim(), plainteRecit: document.getElementById("plainte-recit").value.trim(), plaintePrejudice: document.getElementById("plainte-prejudice").value.trim(),
            renseignementSource: document.getElementById("renseignement-source").value, renseignementContenu: document.getElementById("renseignement-contenu").value.trim(), renseignementSuites: document.getElementById("renseignement-suites").value.trim(),
            auditionQualite: document.getElementById("audition-qualite").value, auditionCadre: document.getElementById("audition-cadre").value, auditionQr: document.getElementById("audition-qr").value.trim(), auditionObservations: document.getElementById("audition-observations").value.trim(),
            rapportDestinataire: document.getElementById("rapport-destinataire").value.trim(), rapportObjet: document.getElementById("rapport-objet").value.trim(), rapportCorps: document.getElementById("rapport-corps").value.trim(),
            constatationObjet: document.getElementById("constatation-objet").value.trim(), constatationDescription: document.getElementById("constatation-description").value.trim(), constatationMesures: document.getElementById("constatation-mesures").value.trim(),
            requisitionOrganisme: document.getElementById("requisition-organisme").value.trim(), requisitionFondement: document.getElementById("requisition-fondement").value, requisitionObjet: document.getElementById("requisition-objet").value.trim(), requisitionDelai: document.getElementById("requisition-delai").value.trim(),
            perquisitionFramework: document.getElementById("perquisition-framework").value, perquisitionDecouverte: document.getElementById("perquisition-decouverte").value, perquisitionHeureFin: document.getElementById("perquisition-heure-fin").value,
            perquisitionDecouvertes: perquisitionDecouvertes.filter(item => item.description && item.description.trim()).map(item => ({ description: item.description.trim(), declaration: item.declaration || "APPARTIENT" })),
            signature: currentSignature
        };
    }

    const gradeFullLabels = Object.fromEntries([...gradeOptions, ...legacyMunicipalGradeOptions, ...municipalGradeOptions, ...gendarmerieGradeOptions]);

    function numberInWords(value) {
        const n = Number(value);
        const units = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
        if (n <= 19) return units[n];
        if (n < 70) {
            const tens = { 20: "vingt", 30: "trente", 40: "quarante", 50: "cinquante", 60: "soixante" };
            const base = Math.floor(n / 10) * 10;
            const rest = n % 10;
            return tens[base] + (rest === 0 ? "" : rest === 1 ? " et un" : `-${units[rest]}`);
        }
        if (n < 80) {
            const rest = n - 60;
            return rest === 11 ? "soixante et onze" : `soixante-${units[rest]}`;
        }
        if (n < 100) {
            const rest = n - 80;
            return n === 80 ? "quatre-vingts" : `quatre-vingt-${units[rest]}`;
        }
        return String(n);
    }

    function yearInWords(year) {
        const n = Number(year);
        const millennium = Math.floor(n / 1000);
        const remainder = n % 1000;
        const remainderText = remainder === 0 ? "" : ` ${numberInWords(remainder)}`;
        const millenniumText = millennium === 2 ? "deux mille" : `${numberInWords(millennium)} mille`;
        return `${millenniumText}${remainderText}`;
    }

    function ordinalDayInWords(day) {
        if (day === 1) return "premier";
        return numberInWords(day);
    }

    function officerLines(data) {
        if (!data.officers.length) return "";
        const names = data.officers.map(row => `${gradeFullLabels[row.grade] || row.grade} ${row.name}`);
        const joined = names.length === 1
            ? names[0]
            : names.length === 2
                ? `${names[0]} et du ${names[1]}`
                : `${names.slice(0, -1).join(", du ")} et du ${names[names.length - 1]}`;
        const isGendarmerie = ["gendarmerie", "gendarme"].includes(String(currentJobName || "").toLocaleLowerCase("fr-FR"));
        return `---Assisté du ${joined}, ${isGendarmerie ? "de la brigade" : "du service"}.---`;
    }

    function commonOpening(data, includeAssistants = true) {
        const date = new Date();
        const parts = (data.time || "00:00").split(":");
        const yearText = yearInWords(date.getFullYear());
        const dayText = ordinalDayInWords(date.getDate());
        const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

        const hourNumber = parseInt(parts[0], 10) || 0;
        const hourText = hourNumber === 1 ? "une" : numberInWords(hourNumber);
        const minute = parseInt(parts[1], 10) || 0;
        const timeText = minute
            ? `${hourText} heure${hourNumber > 1 ? "s" : ""} ${numberInWords(minute)}`
            : `${hourText} heure${hourNumber > 1 ? "s" : ""}`;

        const quality = data.quality === "OPJ"
            ? "Officier de Police Judiciaire"
            : "Agent de Police Judiciaire";

        const officerName = `${currentUser.firstName || ""} ${currentUser.lastName || ""}`.trim() || currentUser.name;

        const isMunicipal = currentRole === "municipal";
        const isGendarmerie = ["gendarmerie", "gendarme"].includes(String(currentJobName || "").toLocaleLowerCase("fr-FR"));
        const functionLine = isMunicipal
            ? `${currentUser.grade}`
            : isGendarmerie
                ? `${currentUser.grade} en fonction à la Brigade Territoriale Autonome d'Évry`
                : `${currentUser.grade} en fonction à CSP Saint-Denis`;
        const residenceLine = isMunicipal
            ? `${quality}`
            : isGendarmerie
                ? `${quality} en résidence à Évry`
                : `${quality} en résidence à Saint-Denis`;
        const lines = [
            `L'an ${yearText},`,
            `Le ${dayText} ${months[date.getMonth()]} à ${timeText},`,
            "",
            "",
            "NOUS,",
            officerName.toLocaleUpperCase("fr-FR"),
            functionLine.toLocaleUpperCase("fr-FR"),
            residenceLine.toLocaleUpperCase("fr-FR"),
            "",
            "",
            `---Étant ${data.location || "au service"}---`
        ];

        if (includeAssistants) {
            const assistants = officerLines(data);
            if (assistants) lines.push(assistants);
        }

        return lines.join("\n");
    }

    // La PM ne rédige jamais de procès-verbal. Ses rapports suivent le formalisme réel des
    // rapports de police municipale (soussignés + qualité d'A.P.J.A. + base légale CGCT/CSI),
    // mais avec un corps factuel court, sans les phrases figées façon PV de la police nationale.
    function municipalSignataires(data) {
        const officerName = `${currentUser.firstName || ""} ${currentUser.lastName || ""}`.trim() || currentUser.name;
        return [
            `${currentUser.grade} ${officerName}`.toLocaleUpperCase("fr-FR"),
            ...data.officers.map(row => `${gradeFullLabels[row.grade] || row.grade} ${row.name}`.toLocaleUpperCase("fr-FR"))
        ];
    }

    function municipalOpening(data) {
        const date = new Date();
        const dayText = ordinalDayInWords(date.getDate());
        const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
        const yearText = yearInWords(date.getFullYear());
        const signataires = municipalSignataires(data);
        const isPlural = signataires.length > 1;
        const qualityLabel = municipalQualityNoun(data.quality, isPlural);

        return [
            `L'an ${yearText}, le ${dayText} ${months[date.getMonth()]},`,
            "",
            "Nous soussigné(s),",
            signataires.join("\n"),
            "",
            `${qualityLabel}, agréés et assermentés, en résidence à la Mairie de Saint-Denis,`,
            "En fonction à la Police Municipale de Saint-Denis,",
            "Agissant en tenue et de service, conformément aux ordres reçus de Monsieur le Maire de Saint-Denis,",
            "Vu les articles 21, 21/2°, 21-1, 21-2, 73 et 429 du Code de Procédure Pénale,",
            "Vu les articles L.2212-1 et suivants du Code Général des Collectivités Territoriales,",
            "Vu l'article L.511-1 du Code de la Sécurité Intérieure,",
            "Nous avons l'honneur de vous rendre compte des faits suivants :"
        ].join("\n");
    }

    function municipalClosing(recipients) {
        const date = new Date();
        const dd = String(date.getDate()).padStart(2, "0");
        const mm = String(date.getMonth() + 1).padStart(2, "0");
        const yyyy = date.getFullYear();
        return [
            `Rapport fait pour être transmis à ${recipients}.`,
            "",
            "En conséquence, nous avons rédigé le présent rapport à toutes fins que vous jugerez utiles.",
            "Fait et clos à Saint-Denis",
            `Le ${dd}/${mm}/${yyyy}`
        ].join("\n");
    }

    function municipalReportText(kind, data, subject, dob) {
        const opening = municipalOpening(data);
        const heading = `${opening}\n\n${labelFor(kind)}`;
        const CHEF_SERVICE = "Monsieur le Chef de Service de la Police Municipale";
        let body;
        let recipients = CHEF_SERVICE;

        if (kind === "GARDE_A_VUE") {
            const decidingOpjName = data.decidingOpj || "l'Officier de Police Judiciaire de la Police Nationale";
            body = `Sur demande de ${decidingOpjName}, Officier de Police Judiciaire de la Police Nationale, sommes chargés de placer en garde à vue la personne ci-après dénommée : ${subject}, né(e) le ${dob}, pour des faits de ${data.infraction || "à préciser"}.\n\nLa mesure prend effet le ${formatDate(data.custodyDate, false)} à ${data.custodyTime || "--:--"}, pour les motifs suivants : ${data.custodyObjectives || "à préciser"}.`;
            recipients = `${CHEF_SERVICE} ainsi qu'à l'Officier de Police Judiciaire de la Police Nationale saisi`;
        } else if (kind === "INTERPELLATION") {
            body = `Ce jour, à ${data.arrestTime || "--:--"} heure, interpellons à ${data.location || "lieu à préciser"}, ${subject}, né(e) le ${dob}, exerçant la profession de ${data.employment || "non renseignée"}, joignable au ${data.phone || "non renseigné"}, pour des faits de ${data.infraction || "à préciser"}.\n\n${data.individualBehavior || data.cicConstat || "Circonstances à préciser."}\n\nRemettons l'intéressé(e) à l'Officier de Police Judiciaire de la Police Nationale de permanence.`;
            recipients = `${CHEF_SERVICE} ainsi qu'à l'Officier de Police Judiciaire de la Police Nationale de permanence`;
        } else if (kind === "AUDITION") {
            const qualityLabels = { TEMOIN: "témoin", VICTIME: "victime", MIS_EN_CAUSE: "mis(e) en cause" };
            body = `Entendons ce jour ${subject}, né(e) le ${dob}, en qualité de ${qualityLabels[data.auditionQualite] || "personne entendue"}, concernant des faits de ${data.infraction || "à préciser"}.\n\nDéclare : ${data.auditionQr || "à compléter"}.`;
        } else if (kind === "CONSTATATION") {
            body = `Ce jour, sommes requis afin de procéder à la constatation suivante, à ${data.location || "lieu à préciser"} : ${data.constatationObjet || "objet à préciser"}.\n\nSur place, constatons : ${data.constatationDescription || "à compléter"}.${data.constatationMesures ? `\n\nMesures prises : ${data.constatationMesures}` : ""}`;
            recipients = `Monsieur le Maire de Saint-Denis ainsi qu'à ${CHEF_SERVICE}`;
        } else if (kind === "REQUISITION") {
            body = `Requérons ${data.requisitionOrganisme || "l'organisme ou la personne requis à préciser"} de nous communiquer, ${data.requisitionDelai || "dans les meilleurs délais"}, dans le cadre de : ${data.requisitionObjet || "objet à compléter"}.`;
        } else if (kind === "RENSEIGNEMENT") {
            const sourceLabels = { ANONYME: "anonyme", INFORMATEUR: "un informateur identifié", CONSTATATION: "une constatation personnelle", AUTRE_SERVICE: "un autre service" };
            body = `Recueillons le renseignement suivant, d'origine ${sourceLabels[data.renseignementSource] || "non précisée"}, concernant des faits de ${data.infraction || "à préciser"} : ${data.renseignementContenu || "à compléter"}.\n\nSuites envisagées : ${data.renseignementSuites || "à préciser"}.`;
        } else if (kind === "PERQUISITION") {
            const frameworkLabel = data.perquisitionFramework === "PRELIMINAIRE" ? "l'enquête préliminaire" : "l'enquête de flagrance";
            const findings = data.perquisitionDecouverte === "OUI" && data.perquisitionDecouvertes.length
                ? data.perquisitionDecouvertes.map((item, index) => `Saisissons et plaçons sous scellé n° ${index + 1} : ${item.description} (l'intéressé déclare que cet objet ${item.declaration === "NAPPARTIENT" ? "ne lui appartient pas" : "lui appartient"}).`).join("\n")
                : `Nos recherches commencées et terminées à ${data.perquisitionHeureFin || "--:--"} ne nous ont permis de découvrir aucun objet ou indice utile à l'enquête.`;
            body = `Poursuivant ${frameworkLabel}, procédons à la perquisition du domicile de ${subject}, né(e) le ${dob}, sis ${data.location || "adresse à préciser"}, en présence de l'intéressé.\n\n${findings}`;
            recipients = `${CHEF_SERVICE} ainsi qu'à l'Officier de Police Judiciaire de la Police Nationale saisi`;
        } else {
            body = `${data.infraction || "à préciser"}.`;
        }

        return `${heading}\n\n${body}\n\n${municipalClosing(recipients)}`;
    }

    function generateDocument() {
        const data = collectStructured();
        const kind = draftKind.value;
        const subject = selectedCitizen ? selectedCitizen.fullname : "AUTEUR NON SÉLECTIONNÉ";
        const dob = selectedCitizen ? selectedCitizen.dateofbirth : "NON RENSEIGNÉE";
        const opening = commonOpening(data, kind !== "INTERPELLATION");
        let text;

        if (currentRole === "municipal" && kind !== "RAPPORT_MAD" && kind !== "RAPPORT") {
            text = municipalReportText(kind, data, subject, dob);
        } else if (kind === "INTERPELLATION") {
            const chefLine = data.chefPatrouille ? `---Agissant conformément aux instructions permanentes du ${data.chefPatrouille}.---` : "";
            const assistantsLine = officerLines(data);
            const vehicleLine = (data.vehicleIndicatif || data.missionLocation)
                ? `---De patrouille portée à bord du véhicule sérigraphié du service indicatif ${data.vehicleIndicatif || "NON RENSEIGNÉ"}, en mission de sécurisation ${data.missionLocation || "NON RENSEIGNÉ"}.---`
                : "";
            const missionOpening = data.missionType === "CIC"
                ? `---Sommes requis par ${isGendarmerieJob() ? "le centre d'opérations et de renseignement de la gendarmerie" : "le centre d'information et de commandement"} afin de ${data.cicMission || "MISSION À PRÉCISER"}.---\n---Nous transportons sur les lieux, où étant à ${data.transportTime || data.time || "--:--"} heure.---\n---Constatons que ${data.cicConstat || "CONSTATATIONS À PRÉCISER"}.---`
                : `---Remarquons un individu${data.individualSignalement ? ` (${data.individualSignalement})` : ""} qui ${data.individualBehavior || "COMPORTEMENT DÉLICTUEUX À PRÉCISER"}.---`;
            const handcuffing = data.handcuffing === "DANGER" ? "---Conformément à l'article 803 du code de procédure pénale, menottons l'intéressé, considéré comme dangereux pour autrui ou pour lui-même.---" : data.handcuffing === "FUITE" ? "---Conformément à l'article 803 du code de procédure pénale, menottons l'intéressé, susceptible de tenter de prendre la fuite.---" : "";
            const friskLine = data.friskResult === "OBJET" && data.friskObjects.length
                ? data.friskObjects.map(item => `---Palpé par mesure de sécurité, il est trouvé porteur, ${item.location || "LOCALISATION À PRÉCISER"}, de ${item.object}.---\n---Interpellé sur l'objet découvert lors de la palpation, l'intéressé nous déclare : "${item.declaration === "NAPPARTIENT" ? "CET OBJET NE M'APPARTIENT PAS" : "CET OBJET M'APPARTIENT"}".---\n---Appréhendons ${item.object} aux fins de remise à l'officier de police judiciaire.---`).join("\n")
                : "---Palpé par mesure de sécurité, il n'est trouvé porteur d'aucun objet dangereux pour lui-même ou autrui.---";
            const identityMode = data.identityMode === "PIECE" ? "au moyen d'une pièce d'identité comportant sa photographie" : "verbalement";
            const hasAssistants = data.officers.length > 0;
            const mainClosing = hasAssistants ? "---Dont procès-verbal, que signent avec nous nos assistants.---" : "---Dont procès-verbal.---";
            const opjName = data.presentationOpj || "l'Officier de Police Judiciaire de permanence";
            const suiteBlock = `---Avisons notre station directrice et ${opjName} de l'interpellation de ${subject} pour les faits de ${data.infraction || "À PRÉCISER"}, celui-ci nous demande de faire retour au service avec l'individu pour le lui présenter dans les plus brefs délais.---\n---Faisons retour avec l'individu interpellé et ${data.transportMenotte === "OUI" ? "menotté" : "non menotté"} à bord du véhicule de service.---\n---Ou étant à ${data.presentationTime || data.time || "--:--"} heure, présentons ${subject} à ${opjName} qui nous demande la rédaction du présent.---`;
            const mentionBlock = data.fprMention === "OUI"
                ? `\n\n---De même suite---\n---Mentionnons que ${subject} fait l'objet d'une fiche au fichier des personnes recherchées pour ${data.fprMotif || "MOTIF À PRÉCISER"}.---\n---Dont annexes.---`
                : `\n\n---De même suite---\n---Mentionnons que ${subject} ne fait l'objet d'aucune fiche au fichier des personnes recherchées.---\n---Dont annexes.---`;
            text = [
                opening,
                chefLine,
                assistantsLine,
                "---Tous revêtus de notre tenue d'uniforme réglementaire.---",
                vehicleLine,
                missionOpening,
                "---Dès lors, vu les faits---",
                "---Agissant en flagrant délit---",
                "---Vu les articles 53 à 73 du code de procédure pénale.---",
                `---Interpellons ${subject} à ${data.arrestTime || "--:--"} heure à hauteur de ${data.location || "lieu précis à préciser"}, pour des faits de ${data.infraction || "motif à préciser"}.---`,
                handcuffing,
                friskLine,
                `---Invitons l'intéressé à nous décliner son identité, ${identityMode}. Il déclare se nommer ${subject}, être né(e) le ${dob}, exercer la profession de ${data.employment || "NON RENSEIGNÉE"} et être joignable au ${data.phone || "NON RENSEIGNÉ"}.---`,
                data.afterInterpellation ? `---${data.afterInterpellation}---` : "",
                suiteBlock,
                mainClosing
            ].filter(Boolean).join("\n") + mentionBlock;
        } else if (kind === "GARDE_A_VUE") {
            const framework = data.inquiryFramework === "PRELIMINAIRE" ? "l'enquête préliminaire" : "l'enquête de flagrance";
            const decidingOpjName = data.decidingOpj || "L'OFFICIER DE POLICE JUDICIAIRE À PRÉCISER";
            const decidingOpjLine = currentRole === "municipal"
                ? `---Agissant sur demande de ${decidingOpjName}, Officier de Police Judiciaire de la Police Nationale, qui nous a demandé, en notre qualité d'Officier de Police Judiciaire de la Police Municipale, de placer en garde à vue la personne ci-après dénommée---`
                : `---Agissant conformément aux instructions et sous le contrôle de ${decidingOpjName}, qui nous a informé de sa décision de placer en garde à vue la personne ci-après dénommée---`;
            text = `${opening}\n\n---Poursuivant ${framework}---\n---Vu les articles 53 et suivants ou 75 et suivants du code de procédure pénale---\n---Vu les articles 62-2 à 63-4-3 du code de procédure pénale---\n${decidingOpjLine}\n---Faisons comparaître devant nous ${subject}, né(e) le ${dob}, exerçant la profession de ${data.employment || "NON RENSEIGNÉE"}, téléphone ${data.phone || "NON RENSEIGNÉ"}.---\n---Lui notifions, en langue ${data.language || "FRANÇAISE"} qu'il ou elle comprend, que cette mesure est prise pour les nécessités de l'enquête concernant l'infraction de ${data.infraction || "À PRÉCISER"}.---\n---Objectifs de la mesure : ${data.custodyObjectives || "À PRÉCISER SELON L'ARTICLE 62-2 DU CODE DE PROCÉDURE PÉNALE"}.---\n---Sur décision de ${decidingOpjName}, la mesure prend effet le ${formatDate(data.custodyDate, false)} à ${data.custodyTime || "--:--"} heure pour une durée de vingt-quatre heures, susceptible d'être prolongée dans les conditions prévues par la loi.---\n---Informons l'intéressé des droits mentionnés aux articles 63-1 à 63-4-2 du code de procédure pénale.---\n\n---Dont procès-verbal.---`;
        } else if (kind === "RAPPORT_MAD") {
            const objects = data.objects.length ? data.objects.map((item, index) => `${index + 1}. ${item}`).join("\n") : "AUCUN OBJET SAISI";
            text = `${municipalOpening(data)}\n\nRAPPORT DE MISE À DISPOSITION\n\n---FONCTIONNAIRES : ${municipalSignataires(data).join(" ; ")}.---\n---HEURE D'INTERPELLATION : ${data.arrestTime || "--:--"}.---\n---MOTIF D'INTERPELLATION : ${data.madReason || data.infraction || "À PRÉCISER"}.---\n---AUTEUR : ${subject}, né(e) le ${dob}, emploi ${data.employment || "NON RENSEIGNÉ"}, téléphone ${data.phone || "NON RENSEIGNÉ"}.---\n\n---COMPTE RENDU DE L'INTERVENTION :---\n---${data.madReport || "À COMPLÉTER"}---\n\n---OBJETS SAISIS :---\n---${objects}---\n\n---La personne désignée ainsi que les objets ci-dessus sont mis à disposition du service compétent pour suite à donner.---\n\n---Dont rapport.---`;
        } else if (kind === "PLAINTE") {
            const misEnCause = data.plainteAuteur ? data.plainteAuteur : "X (AUTEUR NON IDENTIFIÉ À CE STADE)";
            const plainteArticles = data.plainteFramework === "PRELIMINAIRE" ? "53 et suivants" : "75 et suivants";
            const faitsDateTime = data.plainteDateFaits
                ? `${formatDate(data.plainteDateFaits, false)} à ${data.plainteHeureFaits || "--:--"}`
                : "DATE NON RENSEIGNÉE";
            const constatationsLine = `---Constatons que se présente ${subject}, né(e) le ${dob}, exerçant la profession de ${data.employment || "NON RENSEIGNÉE"}, joignable au ${data.phone || "NON RENSEIGNÉ"}, demeurant ${data.location || "NON RENSEIGNÉ"}, qui nous informe avoir été victime de ${data.infraction || "À PRÉCISER"} commis le ${faitsDateTime} à ${data.plainteLieuFaits || "NON RENSEIGNÉ"}.---`;
            const droitsLine = "---Information reçue des droits mentionnés à l'article 10-2 du code de procédure pénale.---";
            const declarationBlock = `---${subject} nous déclare vouloir déposer plainte contre ${misEnCause} :---\n---${data.plainteRecit || "RÉCIT DES FAITS À COMPLÉTER"}---\n\n---Nous déclare avoir subi le préjudice suivant :---\n---${data.plaintePrejudice || "PRÉJUDICE À PRÉCISER"}---\n\n---Après lecture faite, persiste et signe avec nous.---\n\n---Dont procès-verbal.---`;

            if (isPlainteOuverture()) {
                // Premier acte : la plainte ouvre elle-même la procédure -- rend compte à un
                // chef de service, articles cités après les constatations.
                const plainteFrameworkOuverture = data.plainteFramework === "PRELIMINAIRE" ? "enquête préliminaire" : "flagrant délit";
                const chefLine = `---Agissant conformément aux instructions permanentes du ${data.chefPatrouille || "CHEF DE SERVICE NON RENSEIGNÉ"},---`;
                text = `${opening}\n\n${chefLine}\n${constatationsLine}\n---Agissant en ${plainteFrameworkOuverture}.---\n---Vu les articles ${plainteArticles} du code de procédure pénale.---\n${droitsLine}\n${declarationBlock}`;
            } else {
                // Suite de dossier : la procédure est déjà ouverte (ex. par une interpellation
                // en flagrance) -- agit sous le contrôle d'un OPJ, poursuit l'enquête déjà en
                // cours, articles cités avant les constatations.
                const plainteFrameworkSuite = data.plainteFramework === "PRELIMINAIRE" ? "l'enquête préliminaire" : "l'enquête de flagrance";
                const opjLine = `---Agissant conformément aux instructions reçues et sous le contrôle de ${data.chefPatrouille || "L'OFFICIER DE POLICE JUDICIAIRE À PRÉCISER"}, officier de police judiciaire,---`;
                text = `${opening}\n\n${opjLine}\n---Poursuivant ${plainteFrameworkSuite},---\n---Vu les articles ${plainteArticles} du code de procédure pénale.---\n${constatationsLine}\n${droitsLine}\n${declarationBlock}`;
            }
        } else if (kind === "RENSEIGNEMENT") {
            const sourceLabels = { ANONYME: "anonyme", INFORMATEUR: "un informateur identifié", CONSTATATION: "une constatation personnelle", AUTRE_SERVICE: "un autre service" };
            text = `${opening}\n\n---Recueillons le renseignement suivant, dans le cadre de l'infraction de ${data.infraction || "À PRÉCISER"}.---\n---Origine du renseignement : ${sourceLabels[data.renseignementSource] || "NON PRÉCISÉE"}.---\n---Teneur du renseignement :---\n---${data.renseignementContenu || "TENEUR À COMPLÉTER"}---\n\n---Suites envisagées :---\n---${data.renseignementSuites || "À PRÉCISER"}---\n\n---Dont procès-verbal.---`;
        } else if (kind === "AUDITION") {
            const qualityLabels = { TEMOIN: "témoin", VICTIME: "victime", MIS_EN_CAUSE: "mis(e) en cause" };
            const cadreLabels = { LIBRE: "audition libre", GAV: "garde à vue", ART_61_1: "audition libre au sens de l'article 61-1 du code de procédure pénale" };
            text = `${opening}\n\n---Faisons comparaître devant nous ${subject}, né(e) le ${dob}, entendu(e) en qualité de ${qualityLabels[data.auditionQualite] || "personne entendue"}, dans le cadre de ${cadreLabels[data.auditionCadre] || "l'enquête"}, concernant des faits qualifiés de ${data.infraction || "À PRÉCISER"}.---\n---L'informons de son droit de ne pas répondre aux questions qui lui seront posées.---\n\n---À nos questions, la personne entendue déclare :---\n---${data.auditionQr || "QUESTIONS / RÉPONSES À COMPLÉTER"}---\n${data.auditionObservations ? `\n---Observations : ${data.auditionObservations}---\n` : ""}\n---Après lecture faite, persiste et signe avec nous.---\n\n---Dont procès-verbal.---`;
        } else if (kind === "CONSTATATION") {
            text = `${opening}\n\n---Nous rendons sur les lieux, à ${data.location || "LIEU À PRÉCISER"}.---\n---Procédons aux constatations suivantes concernant ${data.constatationObjet || "L'OBJET DE LA CONSTATATION À PRÉCISER"}, se rattachant à l'infraction de ${data.infraction || "À PRÉCISER"} :---\n---${data.constatationDescription || "DESCRIPTION À COMPLÉTER"}---\n${data.constatationMesures ? `\n---Mesures prises : ${data.constatationMesures}---\n` : ""}\n---Dont procès-verbal.---`;
        } else if (kind === "REQUISITION") {
            const fondementLabels = { ART_60_1: "l'article 60-1 du code de procédure pénale", ART_77_1_1: "l'article 77-1-1 du code de procédure pénale", ART_78_2_2: "l'article 78-2-2 du code de procédure pénale", AUTRE: "les dispositions légales applicables" };
            text = `${opening}\n\n---Vu ${fondementLabels[data.requisitionFondement] || "les dispositions légales applicables"}---\n---Requérons ${data.requisitionOrganisme || "L'ORGANISME OU LA PERSONNE REQUIS À PRÉCISER"} de nous communiquer, ${data.requisitionDelai || "dans les meilleurs délais"}, dans le cadre de l'infraction de ${data.infraction || "À PRÉCISER"} :---\n---${data.requisitionObjet || "OBJET DE LA RÉQUISITION À COMPLÉTER"}---\n\n---Informons le requis que le défaut de réponse l'expose aux sanctions prévues par la loi.---\n\n---Dont procès-verbal.---`;
        } else if (kind === "PERQUISITION") {
            const frameworkLabel = data.perquisitionFramework === "PRELIMINAIRE" ? "l'enquête préliminaire" : "l'enquête de flagrance";
            const articles = data.perquisitionFramework === "PRELIMINAIRE" ? "75 et 76" : "56 et 57";
            const searchBlock = `---Poursuivant ${frameworkLabel}.---\n---Vu les articles ${articles} du code de procédure pénale.---\n---Nous transportons au domicile de ${subject}, né(e) le ${dob}, sis ${data.location || "ADRESSE À PRÉCISER"}.---\n---Procédons à la perquisition dudit domicile, en présence de l'intéressé.---`;
            const findingsBlock = data.perquisitionDecouverte === "OUI" && data.perquisitionDecouvertes.length
                ? data.perquisitionDecouvertes.map((item, index) => `---Découvrons : ${item.description}.---\n---Saisissons et plaçons sous scellé n° ${index + 1} l'objet découvert.---\n---Interpellé sur l'objet découvert, l'intéressé nous déclare : "${item.declaration === "NAPPARTIENT" ? "CET OBJET NE M'APPARTIENT PAS" : "CET OBJET M'APPARTIENT"}".---`).join("\n")
                : `---Nos recherches commencées et terminées à ${data.perquisitionHeureFin || "--:--"} ne nous permettent de découvrir aucun objet ou indice susceptible d'intéresser l'enquête.---`;
            text = `${opening}\n\n${searchBlock}\n${findingsBlock}\n\n---Dont procès-verbal, que signe avec nous l'intéressé.---`;
        } else if (kind === "RAPPORT") {
            const officerName = `${currentUser.firstName || ""} ${currentUser.lastName || ""}`.trim() || currentUser.name;
            if (currentRole === "municipal") {
                const qualityLabel = `L'${municipalQualityNoun(data.quality, false).toLocaleUpperCase("fr-FR")}`;
                text = `RAPPORT\n\nPOLICE MUNICIPALE DE SAINT-DENIS — LE ${formatDate(data.date, false)}\n\nDE : ${qualityLabel} ${currentUser.grade} ${officerName}\nÀ : ${data.rapportDestinataire || defaultRapportDestinataire()}\nOBJET : ${data.rapportObjet || "À PRÉCISER"}\n\nAgissant en tenue et de service, conformément aux ordres reçus de Monsieur le Maire de Saint-Denis,\n\nJ'ai l'honneur de rendre compte des faits suivants, concernant ${data.infraction || "l'affaire suivie"} :\n\n${data.rapportCorps || "Compte rendu à compléter."}\n\nDont rapport.`;
            } else if (isGendarmerieJob()) {
                text = `RAPPORT\n\nBRIGADE TERRITORIALE AUTONOME D'ÉVRY — LE ${formatDate(data.date, false)}\n\nDE : ${data.quality === "OPJ" ? "L'OFFICIER DE POLICE JUDICIAIRE" : "L'AGENT DE POLICE JUDICIAIRE"} ${currentUser.grade} ${officerName}\nÀ : ${data.rapportDestinataire || defaultRapportDestinataire()}\nOBJET : ${data.rapportObjet || "À PRÉCISER"}\n\n---J'ai l'honneur de rendre compte des faits suivants, concernant ${data.infraction || "L'AFFAIRE SUIVIE"} :---\n\n---${data.rapportCorps || "COMPTE RENDU À COMPLÉTER"}---\n\n---Dont rapport.---`;
            } else {
                text = `RAPPORT\n\nCSP SAINT-DENIS — LE ${formatDate(data.date, false)}\n\nDE : ${data.quality === "OPJ" ? "L'OFFICIER DE POLICE JUDICIAIRE" : "L'AGENT DE POLICE JUDICIAIRE"} ${currentUser.grade} ${officerName}\nÀ : ${data.rapportDestinataire || defaultRapportDestinataire()}\nOBJET : ${data.rapportObjet || "À PRÉCISER"}\n\n---J'ai l'honneur de rendre compte des faits suivants, concernant ${data.infraction || "L'AFFAIRE SUIVIE"} :---\n\n---${data.rapportCorps || "COMPTE RENDU À COMPLÉTER"}---\n\n---Dont rapport.---`;
            }
        } else {
            text = `${opening}\n\n---Affaire suivie contre ${subject}, né(e) le ${dob}, pour des faits qualifiés de ${data.infraction || "À PRÉCISER"}.---\n\n---Dont procès-verbal.---`;
        }

        draftPreview.textContent = text;
        updatePreviewHeaders();
    }

    function updatePreviewHeaders() {
        const kind = draftKind.value;
        const infraction = document.getElementById("draft-infraction").value.trim() || "MOTIF DE L'INFRACTION";
        let affaireLine;
        if (kind === "PLAINTE") {
            const plaignant = selectedCitizen ? selectedCitizen.fullname : "PLAIGNANT";
            const misEnCause = document.getElementById("plainte-auteur").value.trim() || "X (INCONNU)";
            affaireLine = `PLAIGNANT :\n${plaignant}\n\nMIS EN CAUSE :\n${misEnCause}`;
        } else {
            const subject = selectedCitizen ? selectedCitizen.fullname : "AUTEUR";
            affaireLine = `AFFAIRE :\nC/ ${subject}`;
        }
        document.getElementById("preview-side").textContent = `${affaireLine}\n\n${infraction}\n\nOBJET :\n${labelFor(kind)}`;
    }

    async function saveDraft() {
        const message = document.getElementById("draft-message");
        const saveButton = document.getElementById("draft-save");
        const structured = collectStructured();
        const content = draftPreview.innerText.trim();
        const kind = draftKind.value;
        if (!selectedCitizen || !selectedCitizen.identifier) {
            message.textContent = kind === "PLAINTE" ? "SÉLECTIONNEZ LE PLAIGNANT DEPUIS LA BASE USERS." : "SÉLECTIONNEZ L'AUTEUR DEPUIS LA BASE USERS.";
            return;
        }
        if (structured.infraction.length < 3) { message.textContent = "L'INFRACTION OU LE MOTIF EST OBLIGATOIRE."; return; }
        if (kind === "INTERPELLATION") {
            if (!structured.employment) { message.textContent = "L'EMPLOI DE L'AUTEUR EST OBLIGATOIRE."; return; }
            if (!structured.phone) { message.textContent = "LE TÉLÉPHONE DE L'AUTEUR EST OBLIGATOIRE."; return; }
            if (!structured.location) { message.textContent = "LE LIEU EST OBLIGATOIRE."; return; }
            if (!structured.vehicleIndicatif) { message.textContent = "L'INDICATIF VÉHICULE EST OBLIGATOIRE."; return; }
            if (!structured.missionLocation) { message.textContent = "LE LIEU DE LA MISSION DE SÉCURISATION EST OBLIGATOIRE."; return; }
            if (structured.missionType === "CIC") {
                if (!structured.cicMission) { message.textContent = "LA MISSION CONFIÉE PAR LE C.I.C. EST OBLIGATOIRE."; return; }
                if (!structured.cicConstat) { message.textContent = "LES CONSTATATIONS SUR PLACE SONT OBLIGATOIRES."; return; }
            } else {
                if (!structured.individualSignalement) { message.textContent = "LE SIGNALEMENT SOMMAIRE DE L'INDIVIDU EST OBLIGATOIRE."; return; }
                if (!structured.individualBehavior) { message.textContent = "LE COMPORTEMENT DÉLICTUEUX OBSERVÉ EST OBLIGATOIRE."; return; }
            }
            if (!structured.arrestTime) { message.textContent = "L'HEURE D'INTERPELLATION EST OBLIGATOIRE."; return; }
            if (structured.friskResult === "OBJET" && !friskObjects.some(item => item.object && item.object.trim())) { message.textContent = "PRÉCISEZ AU MOINS UN OBJET TROUVÉ LORS DE LA PALPATION."; return; }
            if (!structured.afterInterpellation) { message.textContent = "LE COMPTE RENDU D'APRÈS INTERPELLATION EST OBLIGATOIRE."; return; }
            if (!structured.presentationOpj) { message.textContent = "L'OPJ AVISÉ / DE PRÉSENTATION EST OBLIGATOIRE."; return; }
            if (structured.fprMention === "OUI" && !structured.fprMotif) { message.textContent = "LE MOTIF DE LA FICHE FPR EST OBLIGATOIRE."; return; }
        }
        if (kind === "PERQUISITION") {
            if (!structured.location) { message.textContent = "LE LIEU (ADRESSE DU DOMICILE) EST OBLIGATOIRE."; return; }
            if (structured.perquisitionDecouverte === "OUI" && !perquisitionDecouvertes.some(item => item.description && item.description.trim())) { message.textContent = "PRÉCISEZ AU MOINS UNE DÉCOUVERTE."; return; }
            if (structured.perquisitionDecouverte !== "OUI" && !structured.perquisitionHeureFin) { message.textContent = "L'HEURE DE FIN DES RECHERCHES EST OBLIGATOIRE."; return; }
        }
        if (content.length < 20) { message.textContent = "GÉNÉREZ PUIS VÉRIFIEZ LE CONTENU DU DOCUMENT."; return; }
        const common = { documentKind: kind, title: labelFor(kind), infraction: structured.infraction, subjectIdentifier: selectedCitizen.identifier, structured, content };
        let callback;
        let payload;
        if (draftMode === "create") { callback = "createProcedure"; payload = common; }
        else if (draftMode === "edit") { callback = "updatePv"; payload = { pvId: editingPv.id, title: common.title, content, structured, infraction: common.infraction, subjectIdentifier: common.subjectIdentifier }; }
        else { callback = "addPv"; payload = { ...common, procedureId: currentProcedureId, type: typeCodes[kind] || kind }; }
        saveButton.disabled = true;
        message.textContent = "";
        const response = await post(callback, payload);
        saveButton.disabled = false;
        if (!response.success) { message.textContent = response.message || "ENREGISTREMENT IMPOSSIBLE"; return; }
        closeDraft();
        if (draftMode === "create") { openWorkspace("continue"); await loadProcedure(response.id); }
        else { if (response.id) selectedPvId = Number(response.id); await loadProcedure(currentProcedureId); }
    }

    // Ouverture rapide d'un dossier : seuls l'auteur et le motif sont exigés -- le PV de saisine
    // est enregistré avec le contenu généré tel quel (mentions "À PRÉCISER" comprises), pour que
    // les collègues puissent immédiatement ajouter leur propre PV sans attendre que le rédacteur
    // ait fini de compléter tous les champs. Le rédacteur complète ensuite son PV via "MODIFIER",
    // qui applique alors les mêmes contrôles obligatoires qu'un enregistrement normal.
    async function quickOpenProcedure() {
        const message = document.getElementById("draft-message");
        const quickButton = document.getElementById("draft-quick-open");
        const kind = draftKind.value;
        if (!selectedCitizen || !selectedCitizen.identifier) {
            message.textContent = kind === "PLAINTE" ? "SÉLECTIONNEZ LE PLAIGNANT DEPUIS LA BASE USERS." : "SÉLECTIONNEZ L'AUTEUR DEPUIS LA BASE USERS.";
            return;
        }
        const structured = collectStructured();
        if (structured.infraction.length < 3) { message.textContent = "L'INFRACTION OU LE MOTIF EST OBLIGATOIRE."; return; }
        generateDocument();
        const content = draftPreview.innerText.trim();
        if (content.length < 20) { message.textContent = "GÉNÉREZ PUIS VÉRIFIEZ LE CONTENU DU DOCUMENT."; return; }
        quickButton.disabled = true;
        message.textContent = "";
        const response = await post("createProcedure", { documentKind: kind, title: labelFor(kind), infraction: structured.infraction, subjectIdentifier: selectedCitizen.identifier, structured, content });
        quickButton.disabled = false;
        if (!response.success) { message.textContent = response.message || "OUVERTURE IMPOSSIBLE"; return; }
        closeDraft();
        openWorkspace("continue");
        await loadProcedure(response.id);
    }

    function openConfirm(message, action) {
        if (!confirmModal || !confirmMessage || !confirmCancel || !confirmDelete) {
            searchMessage.textContent = "FENÊTRE DE CONFIRMATION INTROUVABLE DANS INDEX.HTML";
            return;
        }

        confirmMessage.textContent = message;
        confirmAction = action;
        confirmModal.hidden = false;
    }

    function closeConfirm() {
        if (confirmModal) confirmModal.hidden = true;
        confirmAction = null;
    }

    if (confirmCancel) confirmCancel.addEventListener("click", closeConfirm);

    if (confirmDelete) {
        confirmDelete.addEventListener("click", async () => {
            if (!confirmAction) return;

            const action = confirmAction;
            confirmDelete.disabled = true;

            try {
                await action();
            } finally {
                confirmDelete.disabled = false;
                closeConfirm();
            }
        });
    }

    function deletePv(pv) {
        openConfirm(
            `Confirmer la suppression définitive du PV ${pv.pv_number} ? Cette action est irréversible.`,
            async () => {
                const response = await post("deletePv", { pvId: pv.id });
                if (!response.success) {
                    searchMessage.textContent = response.message || "SUPPRESSION IMPOSSIBLE";
                    return;
                }
                selectedPvId = null;
                await loadProcedure(currentProcedureId);
            }
        );
    }

    function deleteProcedure() {
        if (!currentData) return;

        const procedureNumber = currentData.procedure.procedure_number;

        openConfirm(
            `Confirmer la suppression définitive de la procédure ${procedureNumber} et de tous ses procès-verbaux ? Cette action est irréversible.`,
            async () => {
                const response = await post("deleteProcedure", { procedureId: currentProcedureId });
                if (!response.success) {
                    searchMessage.textContent = response.message || "SUPPRESSION IMPOSSIBLE";
                    return;
                }

                currentProcedureId = null;
                currentData = null;
                detail.innerHTML = '<div class="detail-empty">PROCÉDURE SUPPRIMÉE</div>';
                await listProcedures();
            }
        );
    }

    function openJudgmentModal() {
        if (currentData && currentData.procedure && currentData.procedure.created_by_service === "C.R.I. - DÉPÔT DE PLAINTE EN LIGNE") {
            searchMessage.textContent = "CE DOSSIER PROVIENT D'UN DÉPÔT DE PLAINTE EN LIGNE : IL DOIT ÊTRE CLÔTURÉ DEPUIS GESTION PLAINTES.";
            return;
        }

        document.getElementById("pv-type").innerHTML = '<option value="JUGEMENT">JUGEMENT / CLÔTURE</option>';
        document.getElementById("pv-type").disabled = true;
        document.getElementById("pv-title").value = "JUGEMENT / CLÔTURE";
        document.getElementById("pv-content").value = "";
        document.getElementById("pv-message").textContent = "";
        document.getElementById("pv-modal-title").textContent = "JUGEMENT ET CLÔTURE DE LA PROCÉDURE";
        document.getElementById("pv-save").textContent = "ENREGISTRER ET CLÔTURER";
        judgmentFacts = collectProcedureFacts().map(newJudgmentFact);
        renderJudgmentFacts();
        clearJudgmentSignature();
        judgmentModal.hidden = false;
    }

    document.getElementById("search").addEventListener("click", listProcedures);
    statusFilter.addEventListener("change", listProcedures);
    query.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); listProcedures(); } });
    results.addEventListener("click", event => { const row = event.target.closest("[data-procedure-id]"); if (row) loadProcedure(row.dataset.procedureId, false); });
    detail.addEventListener("click", event => {
        const card = event.target.closest("[data-pv-id]");
        if (!card || !currentData) return;
        selectedPvId = Number(card.dataset.pvId);
        // nouveau clic sur un PV dont le chargement a échoué : on réessaie
        const pv = (currentData.pvs || []).find(item => Number(item.id) === selectedPvId);
        if (pv) delete pv._loadError;
        renderProcedure();
    });

    signalisationButton.addEventListener("click", () => {
        const jobName = String(currentJobName || "").toLocaleLowerCase("fr-FR");
        const allowed = jobName === "police" || jobName === "gendarmerie" || jobName === "gendarme" || (jobName === "gardien" && Number(currentJobGrade) >= 1);

        if (!allowed) {
            homeMessage.textContent = "ACCÈS INTERDIT";

setTimeout(() => {
    homeMessage.textContent = "";
}, 2500);
            return;
        }

        homeMessage.textContent = "";
        openSignalisation();
    });
    document.getElementById("signalisation-search-button").addEventListener("click", searchSignalisationCitizens);
    signalisationSearch.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            searchSignalisationCitizens();
        }
    });
    document.getElementById("signalisation-save-photo").addEventListener("click", saveSignalisationPhoto);
    document.getElementById("signalisation-open-gallery").addEventListener("click", openSignalisationGallery);
    document.getElementById("signalisation-gallery-cancel").addEventListener("click", closeSignalisationGallery);
    // saisir un lien remplace la photo choisie dans la galerie
    document.getElementById("signalisation-photo-url").addEventListener("input", () => { signalisationPhoneChoice = null; });

    document.getElementById("home-create").addEventListener("click", function () { if (currentRole === "magistrate") { homeMessage.textContent = "UN MAGISTRAT NE PEUT PAS CRÉER DE PROCÉDURE."; return; } openDraft("create"); });
    document.getElementById("home-continue").addEventListener("click", function () { if (currentRole === "magistrate") { homeMessage.textContent = "UN MAGISTRAT NE PEUT PAS AJOUTER DE PROCÈS-VERBAL."; return; } openWorkspace("continue"); });
    document.getElementById("home-consult").addEventListener("click", () => openWorkspace("consult"));
    document.getElementById("home-close").addEventListener("click", function () { if (currentRole !== "magistrate") { homeMessage.textContent = "SEUL UN MAGISTRAT PEUT CLÔTURER UNE PROCÉDURE."; return; } openWorkspace("close"); });

    // ------------------------------------------------------------------------
    // PLAINTES (PEL) -- CRÉATION DOSSIER INITIATIVE sert uniquement à créer une
    // plainte et ouvrir une procédure ; SUITE DE DOSSIER permet d'y ajouter des
    // PV ; CONSULTATION PEL ne sert qu'à consulter (tous rôles autorisés) ;
    // GESTION PEL, réservée au magistrat, bascule vers la vue de gestion de
    // plaintecri (tableau des plaintes, jugement, clôture, classement sans
    // suite -- plaintecri applique sa propre vérification serveur isMagistrate).
    // Les plaintes déposées via le C.R.I. (plaintecri) ouvrent la même sorte de
    // procédure automatiquement -- ces boutons couvrent le dépôt fait
    // directement au LRPPN (guichet) et le suivi des dossiers, quelle que soit
    // leur origine.
    // ------------------------------------------------------------------------
    const homePlaintesCreate = document.getElementById("home-plaintes-create");
    const homePlaintesContinue = document.getElementById("home-plaintes-continue");
    const homePlaintesConsultPel = document.getElementById("home-plaintes-consult-pel");
    const homePlaintesGestionPel = document.getElementById("home-plaintes-gestion-pel");

    if (homePlaintesCreate) homePlaintesCreate.addEventListener("click", function () {
        if (currentRole === "magistrate") { homeMessage.textContent = "UN MAGISTRAT NE PEUT PAS CRÉER DE PROCÉDURE."; return; }
        if (currentRole === "municipal") { homeMessage.textContent = "LA POLICE MUNICIPALE NE PEUT PAS RECEVOIR DE PLAINTE : LE PLAIGNANT DOIT SE PRÉSENTER À LA POLICE NATIONALE OU À LA GENDARMERIE."; return; }
        homeMessage.textContent = "";
        openDraft("create", null, "PLAINTE");
    });
    if (homePlaintesContinue) homePlaintesContinue.addEventListener("click", function () {
        if (currentRole === "magistrate") { homeMessage.textContent = "UN MAGISTRAT NE PEUT PAS AJOUTER DE PROCÈS-VERBAL."; return; }
        homeMessage.textContent = "";
        openWorkspace("continue", "PLAINTE");
    });
    if (homePlaintesConsultPel) homePlaintesConsultPel.addEventListener("click", () => openWorkspace("consult", "PLAINTE"));
    if (homePlaintesGestionPel) homePlaintesGestionPel.addEventListener("click", async function () {
        if (currentRole !== "magistrate") { homeMessage.textContent = "SEUL UN MAGISTRAT PEUT ACCÉDER À LA GESTION DES PLAINTES."; return; }
        homeMessage.textContent = "";
        const response = await post("openGestionPel");
        if (!response.success) homeMessage.textContent = response.message || "GESTION PEL INDISPONIBLE.";
    });

    adminButton.addEventListener("click", () => {
        if (!isAdministrator) {
            homeMessage.textContent = "ACCÈS INTERDIT";
            return;
        }
        homeMessage.textContent = "";
        openWorkspace("admin");
    });
    homeButton.addEventListener("click", showHome);
    addPvButton.addEventListener("click", () => openDraft("add"));
    closeProcedureButton.addEventListener("click", openJudgmentModal);

    citizenSearch.addEventListener("input", function () {
        selectedCitizen = null;
        document.getElementById("subject-identifier").value = "";
        document.getElementById("selected-citizen").textContent = "SÉLECTIONNEZ UNE PROPOSITION DE LA BASE USERS";
        clearTimeout(citizenSearchTimer);
        citizenSearchTimer = setTimeout(searchCitizens, 250);
    });
    draftKind.addEventListener("change", () => { showTemplateFields(); updatePreviewHeaders(); });
    document.getElementById("draft-infraction").addEventListener("input", updatePreviewHeaders);
    document.getElementById("mission-type").addEventListener("change", toggleMissionFields);
    document.getElementById("frisk-result").addEventListener("change", toggleFriskFields);
    document.getElementById("perquisition-decouverte").addEventListener("change", toggleDecouverteFields);
    document.getElementById("fpr-mention").addEventListener("change", toggleFprFields);
    document.getElementById("add-officer").addEventListener("click", () => { officers.push({ grade: activeGradeOptionsFor()[0][0], name: "" }); renderOfficerRows(); });
    document.getElementById("add-object").addEventListener("click", () => { seizedObjects.push(""); renderObjectRows(); });
    document.getElementById("add-frisk-object").addEventListener("click", () => { friskObjects.push({ location: "", object: "", declaration: "APPARTIENT" }); renderFriskObjectRows(); });
    document.getElementById("add-perquisition-decouverte").addEventListener("click", () => { perquisitionDecouvertes.push({ description: "", declaration: "APPARTIENT" }); renderDecouverteRows(); });
    document.getElementById("draft-generate").addEventListener("click", generateDocument);
    document.getElementById("draft-quick-open").addEventListener("click", quickOpenProcedure);
    document.getElementById("draft-save").addEventListener("click", saveDraft);
    document.getElementById("draft-cancel").addEventListener("click", closeDraft);
    document.querySelectorAll(".time-input").forEach(attachTimeMask);

    document.getElementById("pv-cancel").addEventListener("click", () => { judgmentModal.hidden = true; });
    document.getElementById("export-request-cancel").addEventListener("click", () => { exportRequestModal.hidden = true; });
    document.getElementById("export-request-confirm").addEventListener("click", () => {
        const name = exportRequestName.value.trim();
        const reason = exportRequestReason.value.trim();
        const errorBox = document.getElementById("export-request-error");

        if (!name || !reason) {
            if (errorBox) { errorBox.style.color = "var(--red)"; errorBox.textContent = "Le nom du demandeur et le motif sont obligatoires."; }
            return;
        }

        exportRequestedBy = name;
        exportReason = reason;
        sendProcedureToDiscord();
    });
    document.getElementById("judgment-facts-list").addEventListener("change", handleJudgmentFactChange);
    document.getElementById("judgment-facts-list").addEventListener("click", handleJudgmentFactClick);
    document.getElementById("judgment-add-fact").addEventListener("click", () => {
        judgmentFacts.push(newJudgmentFact({ subjectIdentifier: "", subjectName: "", infraction: "" }));
        renderJudgmentFacts();
    });
    document.getElementById("pv-generate-judgment").addEventListener("click", () => {
        document.getElementById("pv-content").value = generateJudgmentText(judgmentFacts);
    });
    document.getElementById("pv-save").addEventListener("click", async function () {
        const button = this;
        const content = document.getElementById("pv-content").value.trim();
        const message = document.getElementById("pv-message");
        if (content.length < 20) { message.textContent = "LE JUGEMENT COMPLET EST OBLIGATOIRE."; return; }
        button.disabled = true;
        const response = await post("closeProcedure", { procedureId: currentProcedureId, title: document.getElementById("pv-title").value, content, structured: { facts: judgmentFacts, signature: currentJudgmentSignature } });
        button.disabled = false;
        if (!response.success) { message.textContent = response.message || "CLÔTURE IMPOSSIBLE"; return; }
        judgmentModal.hidden = true;
        await loadProcedure(currentProcedureId);
    });

    function closeApplication(callback) { body.classList.add("closed"); post(callback || "close"); }
    document.getElementById("close").addEventListener("click", () => closeApplication("close"));
    document.getElementById("back").addEventListener("click", () => closeApplication("backToCheops"));
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (!signalisationGalleryModal.hidden) {
            closeSignalisationGallery();
            return;
        }
        closeApplication("close");
    });

    window.addEventListener("message", async event => {
        const data = event.data || {};
        if (data.action === "open") {
            body.classList.remove("closed");
            currentRole = data.role || "";
            currentJobName = data.jobName || "";
            currentJobGrade = Number(data.jobGrade) || 0;
            const lastName = String(data.lastName || "").toLocaleUpperCase("fr-FR");
            const firstName = formatFirstName(data.firstName);
            currentUser = { name: `${lastName} ${firstName}`.trim(), firstName, lastName, grade: String(data.grade || "—").toLocaleUpperCase("fr-FR"), service: String(data.service || "—").toLocaleUpperCase("fr-FR") };
            document.getElementById("user").textContent = currentUser.name || "—";
            document.getElementById("service").textContent = currentUser.service;
            document.getElementById("grade").textContent = currentUser.grade;
            document.getElementById("home-close").classList.toggle("locked", currentRole !== "magistrate");
            document.getElementById("home-create").classList.toggle("locked", currentRole === "magistrate");
            document.getElementById("home-continue").classList.toggle("locked", currentRole === "magistrate");
            if (homePlaintesCreate) homePlaintesCreate.classList.toggle("locked", currentRole === "magistrate" || currentRole === "municipal");
            if (homePlaintesContinue) homePlaintesContinue.classList.toggle("locked", currentRole === "magistrate");
            if (homePlaintesGestionPel) homePlaintesGestionPel.classList.toggle("locked", currentRole !== "magistrate");
            const context = await post("getContext");
            isAdministrator = context && context.isAdministrator === true;
            adminButton.hidden = false;
            if (!hasInitialized) {
                hasInitialized = true;
                showHome();
            }

            setTimeout(function () {
                document.body.setAttribute("tabindex", "-1");
                document.body.focus({ preventScroll: true });
            }, 50);
        }
        if (data.action === "close") {
            body.classList.add("closed");
            clearLrppnCache();
            closeSignalisationGallery();
            phoneImageCache.clear();
        }
        if (data.action === "refreshApplication") { clearLrppnCache(); if (currentProcedureId) loadProcedure(currentProcedureId); else if (workspaceMode) listProcedures(); }
    });
});