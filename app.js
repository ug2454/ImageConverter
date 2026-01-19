const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const formatSelect = document.getElementById("formatSelect");
const qualityWrap = document.getElementById("qualityWrap");
const qualityRange = document.getElementById("qualityRange");
const qualityValue = document.getElementById("qualityValue");
const convertBtn = document.getElementById("convertBtn");
const resultList = document.getElementById("resultList");
const clearBtn = document.getElementById("clearBtn");
const status = document.getElementById("status");

const pendingFiles = [];
const resultUrls = [];

const ANIM_DELAY = 120;

const supportedTypes = ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"];
const supportedExtensions = [".heic", ".heif"];

const formatMap = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function animateIn() {
  const nodes = Array.from(document.querySelectorAll("[data-anim]"));
  nodes.forEach((node, index) => {
    setTimeout(() => node.classList.add("in"), ANIM_DELAY * index);
  });
}

function setStatus(message, tone) {
  status.textContent = message || "";
  status.classList.remove("error", "success");
  if (tone) {
    status.classList.add(tone);
  }
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function isHeif(file) {
  const typeMatch = supportedTypes.includes(file.type);
  const name = file.name.toLowerCase();
  const extMatch = supportedExtensions.some((ext) => name.endsWith(ext));
  return typeMatch || extMatch;
}

function updateConvertButton() {
  const count = pendingFiles.length;
  convertBtn.disabled = count === 0;
  convertBtn.textContent = count === 0 ? "Convert" : `Convert ${count} file${count === 1 ? "" : "s"}`;
}

function updateQualityUI() {
  const isPng = formatSelect.value === "image/png";
  qualityWrap.style.display = isPng ? "none" : "grid";
}

function renderEmptyState() {
  if (!resultList.children.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Drop files to see conversions appear here.";
    resultList.appendChild(empty);
  }
}

function clearEmptyState() {
  const empty = resultList.querySelector(".empty");
  if (empty) {
    empty.remove();
  }
}

function getOutputName(file, extension) {
  const base = file.name.replace(/\.[^/.]+$/, "");
  return `${base}.${extension}`;
}

function addFiles(files) {
  const incoming = Array.from(files);
  if (!incoming.length) return;

  const accepted = [];
  let rejected = 0;

  incoming.forEach((file) => {
    if (isHeif(file)) {
      accepted.push(file);
    } else {
      rejected += 1;
    }
  });

  if (accepted.length) {
    pendingFiles.push(...accepted);
  }

  if (accepted.length && rejected) {
    setStatus(
      `Ready to convert ${pendingFiles.length} file${pendingFiles.length === 1 ? "" : "s"}. Skipped ${rejected} (not HEIC).`,
      "success"
    );
  } else if (accepted.length) {
    setStatus(`Ready to convert ${pendingFiles.length} file${pendingFiles.length === 1 ? "" : "s"}.`, "success");
  } else if (rejected) {
    setStatus(`Skipped ${rejected} file${rejected === 1 ? "" : "s"} (not HEIC).`, "error");
  }

  updateConvertButton();
}

async function convertWithCanvas(file, toType, quality) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  if (typeof bitmap.close === "function") {
    bitmap.close();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Canvas conversion failed"));
        }
      },
      toType,
      toType === "image/png" ? undefined : quality
    );
  });
}

async function convertFile(file, toType, quality) {
  const options = {
    blob: file,
    toType,
  };
  if (toType !== "image/png") {
    options.quality = quality;
  }

  try {
    const result = await window.heic2any(options);
    if (Array.isArray(result)) {
      return result[0];
    }
    return result;
  } catch (error) {
    if (typeof createImageBitmap === "function") {
      return convertWithCanvas(file, toType, quality);
    }
    throw error;
  }
}

function addResultItem(file, blob, extension) {
  clearEmptyState();

  const url = URL.createObjectURL(blob);
  resultUrls.push(url);

  const item = document.createElement("div");
  item.className = "result-item";

  const image = document.createElement("img");
  image.src = url;
  image.alt = `Preview of ${file.name}`;

  const meta = document.createElement("div");
  meta.className = "meta";

  const title = document.createElement("strong");
  title.textContent = getOutputName(file, extension);

  const details = document.createElement("span");
  details.textContent = `Original ${formatBytes(file.size)} | Converted to ${extension.toUpperCase()}`;

  const link = document.createElement("a");
  link.href = url;
  link.download = getOutputName(file, extension);
  link.textContent = "Download";

  meta.appendChild(title);
  meta.appendChild(details);

  item.appendChild(image);
  item.appendChild(meta);
  item.appendChild(link);

  resultList.prepend(item);
  clearBtn.disabled = false;
}

async function handleConvert() {
  if (!pendingFiles.length) return;
  if (!window.heic2any) {
    setStatus("Decoder failed to load. Check your connection and reload.", "error");
    return;
  }

  const filesToConvert = pendingFiles.splice(0, pendingFiles.length);
  const toType = formatSelect.value;
  const extension = formatMap[toType];
  const quality = parseFloat(qualityRange.value);
  let failures = 0;
  let lastError = null;

  convertBtn.disabled = true;
  setStatus("Converting...", "success");

  for (const file of filesToConvert) {
    try {
      const blob = await convertFile(file, toType, quality);
      addResultItem(file, blob, extension);
    } catch (error) {
      console.error(error);
      lastError = error;
      failures += 1;
    }
  }

  updateConvertButton();
  if (failures) {
    const converted = filesToConvert.length - failures;
    if (lastError && `${lastError.message || ""}`.includes("ERR_LIBHEIF format not supported")) {
      setStatus(
        `Converted ${converted} file${converted === 1 ? "" : "s"}. ${failures} failed (unsupported HEIC variant).`,
        "error"
      );
    } else {
      setStatus(`Converted ${converted} file${converted === 1 ? "" : "s"}. ${failures} failed.`, "error");
    }
  } else {
    setStatus("All conversions complete.", "success");
  }
}

function clearResults() {
  resultUrls.forEach((url) => URL.revokeObjectURL(url));
  resultUrls.length = 0;
  resultList.innerHTML = "";
  clearBtn.disabled = true;
  renderEmptyState();
}

formatSelect.addEventListener("change", updateQualityUI);
qualityRange.addEventListener("input", () => {
  qualityValue.textContent = `${Math.round(parseFloat(qualityRange.value) * 100)}%`;
});

fileInput.addEventListener("change", (event) => addFiles(event.target.files));

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragover");
  });
});

dropZone.addEventListener("drop", (event) => {
  addFiles(event.dataTransfer.files);
});

convertBtn.addEventListener("click", handleConvert);
clearBtn.addEventListener("click", clearResults);

document.addEventListener("DOMContentLoaded", () => {
  animateIn();
  updateConvertButton();
  updateQualityUI();
  qualityValue.textContent = `${Math.round(parseFloat(qualityRange.value) * 100)}%`;
  renderEmptyState();
});
