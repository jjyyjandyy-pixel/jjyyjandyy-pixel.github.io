"use strict";

const filters = document.querySelector(".filters");
const search = document.querySelector("#search");
const city = document.querySelector("#city");
const kind = document.querySelector("#kind");
const results = document.querySelector("#results");
const empty = document.querySelector("#empty");
const cityExplorer = document.querySelector("[data-city-explorer]");
const sections = [...document.querySelectorAll(".city-section")].map((node) => ({
  node,
  city: node.dataset.city,
  count: node.querySelector(".city-count span"),
  listings: [...node.querySelectorAll(".listing")].map((entry) => ({
    node: entry, kind: entry.dataset.kind, search: normalize(entry.dataset.search),
  })),
}));

function normalize(value) {
  return value.normalize("NFKC").toLowerCase();
}

const sharePanel = document.querySelector(".filter-share");
const shareButton = document.querySelector(".share-results");
const shareStatus = document.querySelector(".share-status");
const shareUrl = document.querySelector(".share-url");

function restoreFilters() {
  const params = new URL(location.href).searchParams;
  search.value = params.get("q") || "";
  city.value = [...city.options].some((option) => option.value === params.get("city")) ? params.get("city") : "";
  if (kind) kind.value = [...kind.options].some((option) => option.value === params.get("kind")) ? params.get("kind") : "";
}

function resultsUrl() {
  const url = new URL(location.href);
  for (const [key, value] of [["q", search.value.trim()], ["city", city.value], ["kind", kind?.value || ""]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return url;
}

function render() {
  const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
  let total = 0;

  for (const section of sections) {
    let count = 0;
    if (!city.value || city.value === section.city) {
      for (const listing of section.listings) {
        const matches = (!kind?.value || kind.value === listing.kind) &&
          terms.every((term) => listing.search.includes(term));
        listing.node.hidden = !matches;
        if (matches) count += 1;
      }
    }
    section.node.hidden = count === 0;
    section.count.textContent = count;
    total += count;
  }
  const url = resultsUrl();
  if (url.href !== location.href) history.replaceState(null, "", url.href);
  if (shareStatus) shareStatus.textContent = "";
  if (shareUrl) shareUrl.hidden = true;
  empty.hidden = total > 0;
  results.textContent = results.dataset.before + total + results.dataset.after;
}

filters.addEventListener("submit", (event) => event.preventDefault());
search.addEventListener("input", render);
city.addEventListener("change", () => {
  render();
  if (city.value) cityExplorer?.dispatchEvent(new CustomEvent("city-stage-set", { detail: { cityEn: city.value } }));
});
kind?.addEventListener("change", render);
empty.querySelector("button").addEventListener("click", () => {
  filters.reset();
  render();
  search.focus();
});
restoreFilters();
filters.hidden = false;
if (sharePanel) sharePanel.hidden = false;
render();
window.addEventListener("popstate", () => {
  restoreFilters();
  render();
  if (city.value) cityExplorer?.dispatchEvent(new CustomEvent("city-stage-set", { detail: { cityEn: city.value } }));
});
if (city.value) cityExplorer?.dispatchEvent(new CustomEvent("city-stage-set", { detail: { cityEn: city.value } }));
shareButton?.addEventListener("click", async () => {
  const url = resultsUrl();
  url.hash = cityExplorer ? "directory" : "instructors";
  try {
    await navigator.clipboard.writeText(url.href);
    shareStatus.textContent = shareButton.dataset.success;
  } catch {
    shareUrl.value = url.href;
    shareUrl.hidden = false;
    shareUrl.focus();
    shareUrl.select();
    shareStatus.textContent = shareButton.dataset.fallback;
  }
});

function openCity(cityEn) {
  const section = sections.find((entry) => entry.city === cityEn);
  if (!section) return;
  city.value = cityEn;
  search.value = "";
  if (kind) kind.value = "";
  render();
  history.replaceState(null, "", `#${section.node.id}`);
  section.node.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
  const heading = section.node.querySelector("h3");
  heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

cityExplorer?.addEventListener("city-stage-open", (event) => openCity(event.detail.cityEn));
document.querySelector("[data-city-open]")?.addEventListener("click", (event) => {
  if (event.defaultPrevented) return;
  event.preventDefault();
  openCity(event.currentTarget.dataset.city);
});
