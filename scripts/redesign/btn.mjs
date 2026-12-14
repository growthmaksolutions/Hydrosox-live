/**
 * Prints the exact class string the redesign renders for
 *   cn(buttonVariants({ variant, size }), extra)
 * using its own cva definition and tailwind-merge — for call sites whose extra
 * classes override a base class (which the theme cannot resolve at runtime).
 *
 *   node scripts/redesign/btn.mjs secondary default "mt-8 w-full py-3 whitespace-normal"
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "hydrosox-redesign");
const require = createRequire(join(root, "package.json"));
const { cva } = require("class-variance-authority");
const { twMerge } = require("tailwind-merge");
const { clsx } = require("clsx");

const src = readFileSync(join(root, "src/components/ui/button.tsx"), "utf8");
const def = src.slice(src.indexOf("const buttonVariants = cva("), src.indexOf("type ButtonProps"));
const buttonVariants = new Function("cva", `${def}; return buttonVariants;`)(cva);

const [variant = "default", size = "default", extra = ""] = process.argv.slice(2);
console.log(twMerge(clsx(buttonVariants({ variant, size }), extra)));
