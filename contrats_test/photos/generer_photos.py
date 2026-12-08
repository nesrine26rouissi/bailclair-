import cv2, numpy as np, glob, os, sys
rng = np.random.default_rng(42)
src_dir, out_dir = sys.argv[1], sys.argv[2]
for p in sorted(glob.glob(os.path.join(src_dir, "c*-*.png"))):
    page = cv2.imread(p)
    h, w = page.shape[:2]
    # fond : table en bois/gris
    W, H = int(w * 1.25), int(h * 1.2)
    bg = np.full((H, W, 3), (95, 110, 125), np.uint8)
    bg = cv2.add(bg, rng.integers(0, 25, (H, W, 1), dtype=np.uint8).repeat(3, 2))
    bg = cv2.GaussianBlur(bg, (0, 0), 3)
    # perspective : feuille légèrement de travers
    j = lambda s: rng.uniform(-s, s)
    ox, oy = (W - w) / 2, (H - h) / 2
    dst = np.float32([[ox + j(40) + 25, oy + j(30)], [ox + w + j(40) - 10, oy + j(30) + 20],
                      [ox + w + j(40) + 15, oy + h + j(30)], [ox + j(40) - 20, oy + h + j(30) - 15]])
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), dst)
    warped = cv2.warpPerspective(page, M, (W, H))
    mask = cv2.warpPerspective(np.full((h, w), 255, np.uint8), M, (W, H))
    # ombre portée
    shadow = cv2.GaussianBlur(cv2.warpAffine(mask, np.float32([[1, 0, 12], [0, 1, 14]]), (W, H)), (0, 0), 12)
    bg = (bg * (1 - 0.45 * shadow[..., None] / 255)).astype(np.uint8)
    img = np.where(mask[..., None] > 0, warped, bg)
    # éclairage inégal (lampe en haut à gauche) + ombre de téléphone en bas à droite
    yy, xx = np.mgrid[0:H, 0:W]
    light = 1.05 - 0.30 * ((xx / W) * 0.6 + (yy / H) * 0.4)
    blob = np.exp(-(((xx - W * 0.8) / (W * 0.25)) ** 2 + ((yy - H * 0.85) / (H * 0.2)) ** 2))
    light = light - 0.18 * blob
    img = np.clip(img * light[..., None], 0, 255).astype(np.uint8)
    # teinte chaude, léger flou, bruit capteur
    img = cv2.addWeighted(img, 1, np.full_like(img, (0, 10, 25)), 0.5, 0)
    img = cv2.GaussianBlur(img, (0, 0), 0.9)
    img = np.clip(img + rng.normal(0, 5, img.shape), 0, 255).astype(np.uint8)
    name = os.path.basename(p).replace(".png", "")
    c, pg = name.split("-")
    out = os.path.join(out_dir, f"photo_contrat_{c[1:]}_page{int(pg)}.jpg")
    cv2.imwrite(out, img, [cv2.IMWRITE_JPEG_QUALITY, 78])
    print(out, img.shape, os.path.getsize(out) // 1024, "Ko")
