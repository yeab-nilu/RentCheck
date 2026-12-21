"use client";

import { useEffect, useRef, useState } from "react";
import { PHOTO_RULES } from "@/lib/propertyOptions";
import { validatePhotoFile } from "@/lib/validatePropertyForm";
import styles from "./PhotoPicker.module.css";

// Lets the advertiser pick photos, see small previews, remove them, and choose the cover (first) photo.
// `photos` is a list of { id, file, previewUrl } kept by the parent form.
export default function PhotoPicker({ photos, onPhotosChange, disabled }) {
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);
  const latestPhotos = useRef(photos);
  latestPhotos.current = photos;

  // Free the preview images from memory when this component goes away.
  useEffect(() => () => latestPhotos.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);

  function handleFilesPicked(event) {
    const picked = Array.from(event.target.files || []);
    event.target.value = ""; // so the same file can be picked again later

    const problems = [];
    const accepted = [];
    for (const file of picked) {
      const problem = validatePhotoFile(file);
      if (problem) problems.push(problem);
      else accepted.push({ id: crypto.randomUUID(), file, previewUrl: URL.createObjectURL(file) });
    }

    const room = PHOTO_RULES.maxPhotos - photos.length;
    if (accepted.length > room) {
      accepted.slice(room).forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      problems.push(`You can add at most ${PHOTO_RULES.maxPhotos} photos.`);
    }
    onPhotosChange([...photos, ...accepted.slice(0, Math.max(room, 0))]);
    setMessage(problems.join(" "));
  }

  function removePhoto(id) {
    const removed = photos.find((photo) => photo.id === id);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    onPhotosChange(photos.filter((photo) => photo.id !== id));
  }

  function makeCover(id) {
    const chosen = photos.find((photo) => photo.id === id);
    onPhotosChange([chosen, ...photos.filter((photo) => photo.id !== id)]);
  }

  return (
    <div>
      <p className={styles.hint}>
        {PHOTO_RULES.minPhotos} to {PHOTO_RULES.maxPhotos} photos. The first photo is the cover.
        Show the real property: rooms, kitchen, bathroom and outside.
      </p>
      <label className={styles.addButton}>
        {photos.length === 0 ? "Choose photos" : `Add more photos (${photos.length}/${PHOTO_RULES.maxPhotos})`}
        <input
          ref={inputRef}
          className={styles.hiddenInput}
          type="file"
          accept={PHOTO_RULES.acceptedTypes.join(",")}
          multiple
          disabled={disabled || photos.length >= PHOTO_RULES.maxPhotos}
          onChange={handleFilesPicked}
          aria-label="Choose photos"
        />
      </label>

      {photos.length > 0 && (
        <ul className={styles.grid}>
          {photos.map((photo, index) => (
            <li key={photo.id} className={styles.tile}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.previewUrl} alt={`Selected photo ${index + 1}`} />
              {index === 0 && <span className={styles.coverBadge}>Cover</span>}
              <div className={styles.actions}>
                {index !== 0 ? (
                  <button type="button" onClick={() => makeCover(photo.id)} disabled={disabled}>Make cover</button>
                ) : <span />}
                <button type="button" onClick={() => removePhoto(photo.id)} disabled={disabled}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {message && <p className={styles.error} role="alert">{message}</p>}
    </div>
  );
}
