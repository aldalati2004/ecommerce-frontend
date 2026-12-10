import Image from "next/image";
import { laravel, productImageUrl } from "@/shared/api/laravel";
import { allowed, type OperationsContext } from "./operations-context";
import { OperationForm } from "./operation-form";
import { saveProductPhoto } from "./operations-actions";
import { modules } from "./operations-registry";
import { panelTranslator } from "./panel-language";
import { OwnerDialog } from "./owner-dialog";

type Photo = { id: number; path: string; is_primary: boolean };
const operations = modules.images.actions!;

export async function ProductPhotos({ context, productId }: { context: OperationsContext; productId: number }) {
  const t = panelTranslator(context.locale);
  if (!allowed(context, modules.images)) return null;
  const photos = await laravel<Photo[]>(`productsImagePublic/${productId}`, { token: context.token, scope: context.scope });
  function form(action: "create" | "update" | "remove", photo?: Photo) {
    const operation = operations[action];
    if (!allowed(context, operation)) return null;
    const title = action === "create" ? "إضافة صورة" : action === "update" ? "تعديل الصورة" : "حذف الصورة";
    return <OwnerDialog locale={context.locale} title={t(title)} icon={action === "create" ? "plus" : "edit"}
      className={action === "create" ? "button primary stock-button" : "button secondary stock-button"}>
      <OperationForm operation={{ ...operation, label: title, fields: operation.fields?.filter(({ key }) => key !== "product_id") }}
        branches={[]} locale={context.locale} defaults={photo} closeOnSuccess
        submit={saveProductPhoto.bind(null, context.area, context.scope, productId, action, photo?.id)} />
    </OwnerDialog>;
  }
  return <section className="panel-card admin-photo-section">
    <header><h2>{t("الصور")}</h2>{form("create")}</header>
    {photos.length > 0 ? <ul className="admin-photo-grid">{photos.map((photo) => {
      const src = productImageUrl(photo.path.startsWith("/") || /^https?:/.test(photo.path) ? photo.path : "/storage/" + photo.path);
      return <li key={photo.id}>
        {src && <a href={src} target="_blank" rel="noreferrer" aria-label={t("فتح الصورة")}>
          <Image src={src} alt="" width={340} height={270} unoptimized />
        </a>}
        {Boolean(photo.is_primary) && <span className="panel-status" data-tone="positive">{t("الصورة الرئيسية")}</span>}
        <div>{form("update", photo)} {form("remove", photo)}</div>
      </li>;
    })}</ul> : <p className="muted">{t("ما في صور لهالمنتج لسا.")}</p>}
  </section>;
}
