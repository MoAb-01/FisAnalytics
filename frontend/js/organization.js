/**
 * FişAnalytics — Admin Organization Onboarding Modal & Editable Profile Module
 *
 * Triggered immediately after an admin signs in if no organization profile is saved yet.
 * Also drives the Organization Profile view (read-first summary + admin in-place edit).
 */

import { authFetch, formatErrorDetail } from "./auth-client.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const INDUSTRIES = [
  { value: "Accounting & Financial Advisory", i18nKey: "org_ind_accounting" },
  { value: "Retail & E-Commerce", i18nKey: "org_ind_retail" },
  { value: "Food, Beverage & Hospitality", i18nKey: "org_ind_food" },
  { value: "Logistics & Transportation", i18nKey: "org_ind_logistics" },
  { value: "Manufacturing & Industrial", i18nKey: "org_ind_manufacturing" },
  { value: "Technology & Software", i18nKey: "org_ind_tech" },
  { value: "Healthcare & Pharmacy", i18nKey: "org_ind_healthcare" },
  { value: "Construction & Real Estate", i18nKey: "org_ind_construction" },
  { value: "Consulting & Legal Services", i18nKey: "org_ind_services" },
  { value: "__other__", i18nKey: "org_ind_other" },
];

const TEAM_SIZES = ["1-5", "6-20", "21-50", "51-200", "200+"];
const PRESET_VALUES = new Set(INDUSTRIES.filter((i) => i.value !== "__other__").map((i) => i.value));

export function createOrganizationManager({ onOpenProfileView }) {
  const modal = document.getElementById("orgOnboardingModal");
  const stepIntro = document.getElementById("orgStepIntro");
  const modalCard = document.getElementById("orgModalCard");
  const stepWelcome = document.getElementById("orgStepWelcome");
  const stepForm = document.getElementById("orgStepForm");
  const stepContinueBtn = document.getElementById("orgStepContinueBtn");
  const modalForm = document.getElementById("orgModalForm");
  const modalAlert = document.getElementById("orgModalAlert");
  let introTimers = [];

  const reminderBar = document.getElementById("orgReminderBar");
  const reminderBtn = document.getElementById("orgReminderActionBtn");
  const headerChip = document.getElementById("headerOrgChip");
  const headerChipText = document.getElementById("headerOrgChipText");

  const summaryCard = document.getElementById("orgSummaryCard");
  const editCard = document.getElementById("orgEditCard");
  const editTriggerBtn = document.getElementById("orgEditTriggerBtn");
  const readonlyNote = document.getElementById("orgReadonlyNote");
  const profileForm = document.getElementById("orgProfileForm");
  const profileCancelBtn = document.getElementById("orgProfileCancelBtn");
  const profileAlert = document.getElementById("orgProfileAlert");

  let orgState = {
    organization: null,
    needs_onboarding: false,
    can_edit: false,
  };
  let skippedThisSession = false;

  function populateIndustrySelect(selectEl) {
    const prev = selectEl.value;
    selectEl.innerHTML = "";
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = t("org_ph_industry");
    selectEl.appendChild(ph);

    INDUSTRIES.forEach((ind) => {
      const opt = document.createElement("option");
      opt.value = ind.value;
      opt.textContent = t(ind.i18nKey);
      selectEl.appendChild(opt);
    });
    if (prev) selectEl.value = prev;
  }

  function displayIndustry(rawValue) {
    if (!rawValue) return t("org_empty_value");
    const found = INDUSTRIES.find((i) => i.value === rawValue);
    return found ? t(found.i18nKey) : rawValue;
  }

  function bindFormControls(prefix) {
    const nameEl = document.getElementById(`${prefix}OrgName`);
    const indEl = document.getElementById(`${prefix}OrgIndustry`);
    const otherGroup = document.getElementById(`${prefix}OrgOtherGroup`);
    const otherEl = document.getElementById(`${prefix}OrgOther`);
    const vknEl = document.getElementById(`${prefix}OrgVkn`);
    const descEl = document.getElementById(`${prefix}OrgDesc`);
    const counterEl = document.getElementById(`${prefix}OrgDescCount`);
    const sizeGroup = document.getElementById(`${prefix}OrgSizeGroup`);

    populateIndustrySelect(indEl);

    indEl.addEventListener("change", () => {
      const isOther = indEl.value === "__other__";
      otherGroup.hidden = !isOther;
      otherEl.required = isOther;
      if (isOther) otherEl.focus();
    });

    vknEl.addEventListener("input", () => {
      vknEl.value = vknEl.value.replace(/\D+/g, "").slice(0, 11);
    });

    descEl.addEventListener("input", () => {
      counterEl.textContent = `${descEl.value.length} / 280`;
    });

    sizeGroup.querySelectorAll("[data-team-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sizeGroup.querySelectorAll("[data-team-size]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
      });
    });

    return {
      populate(org) {
        nameEl.value = org?.organization_name || "";
        const indVal = org?.industry || "";
        if (!indVal) {
          indEl.value = "";
          otherGroup.hidden = true;
          otherEl.required = false;
          otherEl.value = "";
        } else if (PRESET_VALUES.has(indVal)) {
          indEl.value = indVal;
          otherGroup.hidden = true;
          otherEl.required = false;
          otherEl.value = "";
        } else {
          indEl.value = "__other__";
          otherGroup.hidden = false;
          otherEl.required = true;
          otherEl.value = indVal;
        }
        vknEl.value = org?.tax_id || "";
        descEl.value = org?.business_description || "";
        counterEl.textContent = `${descEl.value.length} / 280`;

        const activeSize = TEAM_SIZES.includes(org?.team_size) ? org.team_size : "1-5";
        sizeGroup.querySelectorAll("[data-team-size]").forEach((b) => {
          const on = b.dataset.teamSize === activeSize;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-pressed", on ? "true" : "false");
        });
      },
      refreshSelectLabels() {
        populateIndustrySelect(indEl);
      },
      readPayload() {
        const orgName = nameEl.value.trim();
        const rawInd = indEl.value === "__other__" ? otherEl.value.trim() : indEl.value.trim();
        const activeBtn = sizeGroup.querySelector("[data-team-size].is-active");
        const teamSize = activeBtn?.dataset.teamSize || "1-5";
        const vkn = vknEl.value.replace(/\D+/g, "").trim();
        const desc = descEl.value.trim();

        if (vkn && vkn.length !== 10 && vkn.length !== 11) {
          throw new Error(t("org_vkn_invalid"));
        }
        return {
          organization_name: orgName,
          industry: rawInd,
          team_size: teamSize,
          business_description: desc || null,
          tax_id: vkn || null,
        };
      },
    };
  }

  const modalCtrl = bindFormControls("modal");
  const profileCtrl = bindFormControls("profile");

  function renderUI() {
    const org = orgState.organization;
    const isAdmin = orgState.can_edit;

    // Header Org Chip
    if (org) {
      headerChip.hidden = false;
      headerChip.classList.remove("is-incomplete");
      headerChipText.textContent = org.organization_name;
      headerChip.title = org.organization_name;
    } else if (isAdmin) {
      headerChip.hidden = false;
      headerChip.classList.add("is-incomplete");
      headerChipText.textContent = t("org_header_setup");
      headerChip.title = t("org_modal_title");
    } else {
      headerChip.hidden = true;
    }

    // Reminder strip inside Workspace if admin skipped onboarding
    reminderBar.hidden = !(isAdmin && !org && skippedThisSession);

    // Organization Profile summary view
    document.getElementById("sumOrgName").textContent = org?.organization_name || t("org_empty_value");
    document.getElementById("sumOrgIndustry").textContent = displayIndustry(org?.industry);
    document.getElementById("sumOrgTeamSize").textContent = org?.team_size || t("org_empty_value");
    document.getElementById("sumOrgVkn").textContent = org?.tax_id || t("org_empty_value");
    document.getElementById("sumOrgDesc").textContent = org?.business_description || t("org_empty_value");

    editTriggerBtn.hidden = !isAdmin;
    readonlyNote.hidden = isAdmin;
  }

  function showStep(step, animateSwap = false) {
    const isWelcome = step === "welcome";
    if (!stepWelcome || !stepForm) return;
    const incoming = isWelcome ? stepWelcome : stepForm;
    const outgoing = isWelcome ? stepForm : stepWelcome;

    const revealIncoming = () => {
      outgoing.classList.remove("is-step-out", "is-step-in");
      outgoing.hidden = true;
      incoming.hidden = false;
      incoming.classList.remove("is-step-out", "is-step-in");
      void incoming.offsetWidth;
      incoming.classList.add("is-step-in");
      modal.setAttribute("aria-labelledby", isWelcome ? "orgWelcomeTitle" : "orgModalTitle");
      if (!isWelcome) {
        document.getElementById("modalOrgName")?.focus();
      }
    };

    if (animateSwap && !outgoing.hidden) {
      outgoing.classList.remove("is-step-in");
      outgoing.classList.add("is-step-out");
      setTimeout(revealIncoming, 210);
    } else {
      revealIncoming();
    }
  }

  function clearIntroTimers() {
    introTimers.forEach((id) => clearTimeout(id));
    introTimers = [];
  }

  function openModal() {
    clearIntroTimers();
    modalAlert.hidden = true;
    modalCtrl.populate(orgState.organization);
    modal.hidden = false;

    if (stepIntro && modalCard) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      modalCard.hidden = true;
      modalCard.classList.remove("is-card-in");
      stepIntro.hidden = false;
      stepIntro.classList.remove("is-intro-in", "is-intro-out");
      void stepIntro.offsetWidth;
      stepIntro.classList.add("is-intro-in");
      modal.setAttribute("aria-labelledby", "orgIntroTitle");

      const holdMs = reduced ? 300 : 1550;
      const outMs = reduced ? 80 : 380;

      introTimers.push(
        setTimeout(() => {
          stepIntro.classList.remove("is-intro-in");
          stepIntro.classList.add("is-intro-out");
          introTimers.push(
            setTimeout(() => {
              stepIntro.hidden = true;
              stepIntro.classList.remove("is-intro-out");
              modalCard.hidden = false;
              modalCard.classList.remove("is-card-in");
              void modalCard.offsetWidth;
              modalCard.classList.add("is-card-in");
              showStep("welcome", false);
            }, outMs)
          );
        }, holdMs)
      );
    } else {
      showStep("welcome", false);
    }
  }

  function closeModal() {
    clearIntroTimers();
    modal.hidden = true;
  }

  async function saveOrganization(payload, alertEl, onSuccess) {
    alertEl.hidden = true;
    const resp = await authFetch("/api/v1/organization", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(formatErrorDetail(data, "Could not save organization profile."));
    }
    orgState = data;
    skippedThisSession = false;
    renderUI();
    showToast(t("org_saved_toast"), "success");
    if (typeof onSuccess === "function") onSuccess();
  }

  modalForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = modalForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const payload = modalCtrl.readPayload();
      await saveOrganization(payload, modalAlert, () => closeModal());
    } catch (err) {
      modalAlert.hidden = false;
      modalAlert.className = "inline-alert alert-error";
      modalAlert.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
    }
  });

  stepContinueBtn?.addEventListener("click", () => {
    showStep("form", true);
  });

  reminderBtn.addEventListener("click", () => openModal());

  headerChip.addEventListener("click", () => {
    if (!orgState.organization && orgState.can_edit) {
      openModal();
      return;
    }
    summaryCard.hidden = false;
    editCard.hidden = true;
    if (typeof onOpenProfileView === "function") onOpenProfileView();
  });

  editTriggerBtn.addEventListener("click", () => {
    profileAlert.hidden = true;
    profileCtrl.populate(orgState.organization);
    summaryCard.hidden = true;
    editCard.hidden = false;
    document.getElementById("profileOrgName")?.focus();
  });

  profileCancelBtn.addEventListener("click", () => {
    editCard.hidden = true;
    summaryCard.hidden = false;
  });

  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = profileForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const payload = profileCtrl.readPayload();
      await saveOrganization(payload, profileAlert, () => {
        editCard.hidden = true;
        summaryCard.hidden = false;
      });
    } catch (err) {
      profileAlert.hidden = false;
      profileAlert.className = "inline-alert alert-error";
      profileAlert.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
    }
  });

  async function loadAndCheckOnboarding() {
    skippedThisSession = false;
    try {
      const resp = await authFetch("/api/v1/organization");
      if (resp.ok) {
        orgState = await resp.json();
      }
    } catch {
      orgState = { organization: null, needs_onboarding: false, can_edit: false };
    }
    renderUI();
    if (orgState.needs_onboarding) {
      openModal();
    }
  }

  function refreshTranslations() {
    modalCtrl.refreshSelectLabels();
    profileCtrl.refreshSelectLabels();
    renderUI();
  }

  function reset() {
    orgState = { organization: null, needs_onboarding: false, can_edit: false };
    skippedThisSession = false;
    closeModal();
    headerChip.hidden = true;
    reminderBar.hidden = true;
  }

  return {
    loadAndCheckOnboarding,
    refreshTranslations,
    openModal,
    closeModal,
    isModalOpen: () => !modal.hidden,
    reset,
  };
}
