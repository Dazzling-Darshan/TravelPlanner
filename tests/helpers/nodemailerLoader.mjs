export async function resolve(specifier, context, nextResolve) {
    if (specifier === "nodemailer") {
        return {
            shortCircuit: true,
            url: new URL("./nodemailerStub.mjs", import.meta.url).href,
        };
    }
    return nextResolve(specifier, context);
}
