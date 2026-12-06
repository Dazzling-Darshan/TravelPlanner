export default {
    createTransport() {
        throw new Error("nodemailer.createTransport must be mocked in tests");
    },
};
