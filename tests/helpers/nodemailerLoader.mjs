export async function resolve(specifier, context, nextResolve) {
    if (specifier === "nodemailer") {
        try {
            return await nextResolve(specifier, context);
        } catch {
            return {
                shortCircuit: true,
                url: new URL("./nodemailerStub.mjs", import.meta.url).href,
            };
        }
    }
    return nextResolve(specifier, context);
}
