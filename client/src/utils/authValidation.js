import { z } from "zod";

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .min(1, "Email is required")
        .email("Please enter a valid email address"),
    password: z
        .string()
        .min(1, "Password is required")
        .min(5, "Password must be at least 5 characters"),
});

export const registerSchema = z.object({
    username: z
        .string()
        .trim()
        .min(3, "Username must be at least 3 characters")
        .max(30, "Username must be at most 30 characters")
        .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),
    email: z
        .string()
        .trim()
        .min(1, "Email is required")
        .email("Please enter a valid email address"),
    password: z
        .string()
        .min(6, "Password must be at least 6 characters")
        .max(100, "Password is too long")
        .regex(/[A-Za-z]/, "Password must contain at least one letter")
        .regex(/[0-9]/, "Password must contain at least one number"),
    role: z.enum(["user", "organiser"]),
});

export const profileSchema = z.object({
    username: z
        .string()
        .trim()
        .min(3, "Username must be at least 3 characters")
        .max(30, "Username must be at most 30 characters")
        .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),
    phone: z
        .string()
        .trim()
        .refine(
            (val) => val === "" || /^[+]?[0-9\s\-()]{7,18}$/.test(val),
            "Please enter a valid phone number"
        ),
    bio: z
        .string()
        .trim()
        .max(300, "Bio must be 300 characters or fewer"),
});

export const changePasswordSchema = z
    .object({
        currentPassword: z
            .string()
            .min(1, "Current password is required"),
        newPassword: z
            .string()
            .min(6, "New password must be at least 6 characters")
            .max(100, "Password is too long")
            .regex(/[A-Za-z]/, "Password must contain at least one letter")
            .regex(/[0-9]/, "Password must contain at least one number"),
        confirmPassword: z
            .string()
            .min(1, "Please confirm your new password"),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "New passwords do not match",
        path: ["confirmPassword"],
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
        message: "New password must be different from current password",
        path: ["newPassword"],
    });

/**
 * Validates form input against a Zod schema and returns field-level errors.
 */
export function validateWithSchema(schema, values) {
    const result = schema.safeParse(values);
    if (result.success) {
        return { success: true, data: result.data, fieldErrors: {} };
    }

    const fieldErrors = {};
    for (const issue of result.error.issues) {
        const key = issue.path[0];
        if (key && !fieldErrors[key]) {
            fieldErrors[key] = issue.message;
        }
    }

    return { success: false, data: null, fieldErrors };
}

