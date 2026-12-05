import type { ClientSession } from "mongodb";
import type { PublicSettings } from "@nutdeli/contracts";
import type { mediaStorage, ImageUpload } from "../media/storage.js";
import type { settingsRepository, SettingsDocument } from "./repository.js";
export class SettingsError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function invalidSettings(): never {
  throw new SettingsError(
    400,
    "INVALID_SETTINGS",
    "Tên cửa hàng phải có từ 1 đến 100 ký tự; phí giao hàng phải là số nguyên VND từ 0 đến 1.000.000.000.",
  );
}
function dto(shop: SettingsDocument): PublicSettings {
  return {
    shopName: shop.shopName,
    logoUrl: shop.logo ? "/api/settings/logo/" + shop.logo.id : null,
    shippingFee: shop.shippingFee,
  };
}
export function settingsService(
  repository: ReturnType<typeof settingsRepository>,
  media: ReturnType<typeof mediaStorage>,
) {
  return {
    async getPublic(session?: ClientSession): Promise<PublicSettings | null> {
      const shop = await repository.findShop(session);
      return shop ? dto(shop) : null;
    },
    async getAdmin(): Promise<PublicSettings> {
      const shop = await repository.findShop();
      if (!shop)
        throw new SettingsError(
          503,
          "SETTINGS_UNAVAILABLE",
          "Chưa thể tải cấu hình cửa hàng.",
        );
      return dto(shop);
    },
    async update(input: unknown): Promise<PublicSettings> {
      if (!input || typeof input !== "object" || Array.isArray(input))
        invalidSettings();
      const body = input as Record<string, unknown>;
      const keys = Object.keys(body);
      if (
        !keys.length ||
        keys.some((key) => !["shopName", "shippingFee"].includes(key))
      )
        invalidSettings();
      const fields: { shopName?: string; shippingFee?: number } = {};
      if ("shopName" in body) {
        if (
          typeof body.shopName !== "string" ||
          body.shopName.trim().length < 1 ||
          body.shopName.trim().length > 100 ||
          Array.from(body.shopName).some(
            (character) =>
              character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
          )
        )
          invalidSettings();
        fields.shopName = body.shopName.trim();
      }
      if ("shippingFee" in body) {
        if (
          typeof body.shippingFee !== "number" ||
          !Number.isSafeInteger(body.shippingFee) ||
          body.shippingFee < 0 ||
          body.shippingFee > 1_000_000_000
        )
          invalidSettings();
        fields.shippingFee = body.shippingFee;
      }
      await repository.ensureShop();
      return dto((await repository.updateFields(fields))!);
    },
    async uploadLogo(file: ImageUpload): Promise<PublicSettings> {
      const staged = await media.stage(file.bytes, file.mediaType);
      let previous: SettingsDocument;
      try {
        await repository.ensureShop();
        const replaced = await repository.replaceLogo(staged);
        if (!replaced)
          throw new SettingsError(
            409,
            "SETTINGS_CONFLICT",
            "Cấu hình vừa thay đổi. Vui lòng tải lại.",
          );
        previous = replaced;
      } catch (error) {
        await media.remove(staged.id);
        throw error;
      }
      // Commit before cleanup. Only this atomic swap's displaced settings-owned ID can be removed.
      if (previous.logo) {
        try {
          await media.remove(previous.logo.id);
        } catch {
          console.error(JSON.stringify({ event: "shop_logo_cleanup_failed" }));
        }
      }
      return dto((await repository.findShop())!);
    },
    async logoFile(id: string) {
      if (
        !/^[a-f0-9]{32}$/.test(id) ||
        (await repository.findShop())?.logo?.id !== id
      )
        throw new SettingsError(404, "MEDIA_NOT_FOUND", "Không tìm thấy ảnh.");
      return media.filePath(id);
    },
  };
}
