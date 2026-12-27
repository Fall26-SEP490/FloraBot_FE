import { z } from 'zod';
import { flowerColors, flowerTags, tagIsKnown } from '@/shared/lib/flower-tags';

export const REQUIRED_FLOWER_TAGS_MESSAGE = 'Chọn ít nhất một loại hoa và một màu.';

const quantitySchema = z
  .number('Nhập tồn bó tại shop bằng số.')
  .int('Tồn bó tại shop phải là số nguyên.')
  .min(0, 'Tồn bó tại shop không được âm.')
  .max(2147483647, 'Tồn bó tại shop tối đa 2.147.483.647.');

export const priceSchema = z.object({
  price: z
    .number('Nhập giá bán bằng số.')
    .int('Giá bán phải là số nguyên.')
    .positive('Giá bán phải lớn hơn 0.')
    .max(Number.MAX_SAFE_INTEGER, 'Giá bán vượt giới hạn cho phép.'),
});

export const dimensionLimits = { lengthCm: 30, widthCm: 30, heightCm: 35 } as const;

const dimensionSchema = (label: string, max: number) =>
  z
    .number(`Nhập ${label.toLowerCase()} bằng số.`)
    .min(0.01, `${label} phải từ 0.01 cm trở lên.`)
    .max(max, `${label} tối đa ${max} cm.`)
    .refine(
      (val) => Number.isFinite(val) && Math.abs(Math.round(val * 100) - val * 100) < 1e-6,
      `${label} tối đa 2 chữ số thập phân.`,
    );

export const productMetadataSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Nhập tên mẫu hoa (tối thiểu 1 ký tự).')
      .max(120, 'Tên mẫu hoa tối đa 120 ký tự.'),
    description: z.string().max(2000, 'Mô tả tối đa 2000 ký tự.'),
    price: z
      .number('Nhập giá bán bằng số.')
      .int('Giá bán phải là số nguyên.')
      .positive('Giá bán phải lớn hơn 0.')
      .max(Number.MAX_SAFE_INTEGER, 'Giá bán vượt giới hạn cho phép.'),
    lengthCm: dimensionSchema('Chiều dài', dimensionLimits.lengthCm),
    widthCm: dimensionSchema('Chiều rộng', dimensionLimits.widthCm),
    heightCm: dimensionSchema('Chiều cao', dimensionLimits.heightCm),
    tagsInput: z.string().max(1500, 'Danh sách từ khóa quá dài.'),
    quantity: quantitySchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.tagsInput) {
      const raw = data.tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      if (raw.length > 20) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['tagsInput'],
          message: 'Tối đa 20 từ khóa.',
        });
      }
      const duplicates = raw.filter((item, idx) => raw.indexOf(item) !== idx);
      if (duplicates.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['tagsInput'],
          message: `Từ khóa trùng lặp: "${duplicates[0]}". Mỗi từ khóa chỉ nhập một lần.`,
        });
      }
      const tooLong = raw.find((t) => t.length > 64);
      if (tooLong) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['tagsInput'],
          message: 'Mỗi từ khóa tối đa 64 ký tự.',
        });
      }
    }
  });

export const productCreateSchema = z
  .intersection(
    productMetadataSchema,
    z.object({
      quantity: quantitySchema,
    }),
  )
  .superRefine((data, ctx) => {
    const tags = data.tagsInput.split(',').map((tag) => tag.trim());
    if (
      !tags.some((tag) => tagIsKnown(tag, 'flower', flowerTags)) ||
      !tags.some((tag) => tagIsKnown(tag, 'color', flowerColors))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['tagsInput'],
        message: REQUIRED_FLOWER_TAGS_MESSAGE,
      });
    }
  });

export type ProductFormValues = z.infer<typeof productMetadataSchema>;
export type ProductCreateFormValues = z.infer<typeof productCreateSchema>;
