const express = require("express");
const path = require("path");
const multer = require("multer");
const { PDFParse } = require("pdf-parse");
const fs = require("fs");

const app = express();
const PORT = 3000;

// ===============================
// BASIC SETUP
// ===============================

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// ===============================
// MULTER - PDF UPLOAD
// ===============================

const upload = multer({
    dest: "uploads/",
    fileFilter: (req, file, cb) => {
        if (file.mimetype === "application/pdf") {
            cb(null, true);
        } else {
            cb(new Error("Only PDF files are allowed."));
        }
    }
});

// ===============================
// COMPANY NAME NORMALIZATION
// ===============================

function normalizeCompanyName(name) {
    if (!name) return "";

    return name
        .toLowerCase()
        .replace(/\bpvt\.?\s*ltd\.?\b/g, "private limited")
        .replace(/\bprivate\s+limited\b/g, "private limited")
        .replace(/[^a-z0-9 ]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

// ===============================
// HOME PAGE
// ===============================

app.get("/", (req, res) => {
    res.render("index");
});

// ===============================
// UPLOAD + ANALYSIS
// ===============================

app.post("/upload", upload.array("documents", 10), async (req, res) => {

    let gstCompany = null;
    let udyamCompany = null;
    let bidderTurnover = null;
    let oemExpiryDate = null;
    let experienceContracts = null;
    let blacklistingStatus = null;

    // Store document information
    const documents = [];

    // ===============================
    // READ ALL UPLOADED PDFs
    // ===============================

    for (const file of req.files) {

        try {

            const buffer = fs.readFileSync(file.path);

            const parser = new PDFParse({
                data: buffer
            });

            const result = await parser.getText();
            const text = result.text;

            await parser.destroy();

            // ===============================
            // DOCUMENT TYPE DETECTION
            // ===============================

            let documentType = "Unknown";

            if (/GSTIN/i.test(text)) {
                documentType = "GST Certificate";
            }
            else if (/Udyam/i.test(text)) {
                documentType = "Udyam Certificate";
            }
            else if (/Turnover/i.test(text)) {
                documentType = "Financial Summary";
            }
            else if (/OEM/i.test(text)) {
                documentType = "OEM Authorization";
            }
            else if (/Completed Contracts/i.test(text)) {
                documentType = "Experience Certificate";
            }
            else if (/blacklisted|debarred/i.test(text)) {
                documentType = "Blacklisting Declaration";
            }

            documents.push({
                filename: file.originalname,
                type: documentType
            });

            // ===============================
            // GST EXTRACTION
            // ===============================

            if (documentType === "GST Certificate") {

                const gstinMatch = text.match(
                    /GSTIN:\s*([A-Z0-9]{15})/i
                );

                const legalNameMatch = text.match(
                    /Legal Name:\s*(.+)/i
                );

                const statusMatch = text.match(
                    /Status:\s*(.+)/i
                );

                const registrationDateMatch = text.match(
                    /Registration Date:\s*(.+)/i
                );

                const gstin = gstinMatch
                    ? gstinMatch[1].trim()
                    : null;

                const company = legalNameMatch
                    ? legalNameMatch[1].trim()
                    : null;

                const status = statusMatch
                    ? statusMatch[1].trim()
                    : null;

                const registrationDate = registrationDateMatch
                    ? registrationDateMatch[1].trim()
                    : null;

                gstCompany = company;

                console.log("\nGST CERTIFICATE");
                console.log("GSTIN:", gstin);
                console.log("Company:", company);
                console.log("Status:", status);
                console.log("Registration Date:", registrationDate);
            }

            // ===============================
            // UDYAM EXTRACTION
            // ===============================

            if (documentType === "Udyam Certificate") {

                const enterpriseMatch = text.match(
                    /Enterprise:\s*(.+)/i
                );

                const udyamNumberMatch = text.match(
                    /Udyam No\.:\s*(.+)/i
                );

                const typeMatch = text.match(
                    /Type:\s*(.+)/i
                );

                const registrationDateMatch = text.match(
                    /Registration Date:\s*(.+)/i
                );

                const enterprise = enterpriseMatch
                    ? enterpriseMatch[1].trim()
                    : null;

                const udyamNumber = udyamNumberMatch
                    ? udyamNumberMatch[1].trim()
                    : null;

                const type = typeMatch
                    ? typeMatch[1].trim()
                    : null;

                const registrationDate = registrationDateMatch
                    ? registrationDateMatch[1].trim()
                    : null;

                udyamCompany = enterprise;

                console.log("\nUDYAM CERTIFICATE");
                console.log("Enterprise:", enterprise);
                console.log("Udyam No.:", udyamNumber);
                console.log("Type:", type);
                console.log("Registration Date:", registrationDate);
            }

            // ===============================
            // FINANCIAL EXTRACTION
            // ===============================

            if (documentType === "Financial Summary") {

                const companyMatch = text.match(
                    /(?:Company|Bidder):\s*(.+)/i
                );

                const fyMatch = text.match(
                    /FY:\s*(.+)/i
                );

                const turnoverMatch = text.match(
                    /Turnover:\s*(?:₹|INR)?\s*([\d,]+)/i
                );

                const company = companyMatch
                    ? companyMatch[1].trim()
                    : null;

                const financialYear = fyMatch
                    ? fyMatch[1].trim()
                    : null;

                const turnover = turnoverMatch
                    ? turnoverMatch[1].trim()
                    : null;

                if (turnover) {
                    bidderTurnover = Number(
                        turnover.replace(/,/g, "")
                    );
                }

                console.log("\nFINANCIAL SUMMARY");
                console.log("Company:", company);
                console.log("Financial Year:", financialYear);
                console.log(
                    "Turnover:",
                    turnover || "Not Found"
                );
            }

            // ===============================
            // OEM AUTHORIZATION EXTRACTION
            // ===============================

            if (documentType === "OEM Authorization") {

                const oemMatch = text.match(
                    /OEM:\s*(.+)/i
                );

                const resellerMatch = text.match(
                    /Authorized Reseller:\s*(.+)/i
                );

                const validUntilMatch = text.match(
                    /Valid Until:\s*(.+)/i
                );

                const oem = oemMatch
                    ? oemMatch[1].trim()
                    : null;

                const reseller = resellerMatch
                    ? resellerMatch[1].trim()
                    : null;

                const validUntil = validUntilMatch
                    ? validUntilMatch[1].trim()
                    : null;

                oemExpiryDate = validUntil;

                console.log("\nOEM AUTHORIZATION");
                console.log("OEM:", oem);
                console.log("Authorized Reseller:", reseller);
                console.log("Valid Until:", validUntil);
            }

            // ===============================
            // EXPERIENCE EXTRACTION
            // ===============================

            if (documentType === "Experience Certificate") {

                const companyMatch = text.match(
                    /(?:Company|Bidder):\s*(.+)/i
                );

                const contractsMatch = text.match(
                    /Completed Contracts:\s*(\d+)/i
                );

                const periodMatch = text.match(
                    /Period:\s*(.+)/i
                );

                const company = companyMatch
                    ? companyMatch[1].trim()
                    : null;

                const contracts = contractsMatch
                    ? Number(contractsMatch[1])
                    : null;

                const period = periodMatch
                    ? periodMatch[1].trim()
                    : null;

                experienceContracts = contracts;

                console.log("\nEXPERIENCE CERTIFICATE");
                console.log("Company:", company);
                console.log("Completed Contracts:", contracts);
                console.log("Period:", period);
            }

            // ===============================
            // BLACKLISTING EXTRACTION
            // ===============================

            if (documentType === "Blacklisting Declaration") {

                if (
                    /not\s+blacklisted\s+or\s+debarred/i.test(text) ||
                    (
                        /not\s+blacklisted/i.test(text) &&
                        /not\s+debarred/i.test(text)
                    )
                ) {
                    blacklistingStatus = "CLEAR";
                }
                else if (
                    /\b(?:blacklisted|debarred)\b/i.test(text)
                ) {
                    blacklistingStatus = "BLACKLISTED";
                }

                console.log(
                    "\nBlacklisting Status:",
                    blacklistingStatus || "Not Found"
                );
            }

        } catch (error) {

            console.log(
                `Error reading ${file.originalname}:`,
                error.message
            );
        }
    }

    // =====================================================
    // CROSS-DOCUMENT VERIFICATION
    // =====================================================

    let companyNameCheck = "REVIEW";

    if (gstCompany && udyamCompany) {

        if (
            normalizeCompanyName(gstCompany) ===
            normalizeCompanyName(udyamCompany)
        ) {
            companyNameCheck = "PASS";
        }
        else {
            companyNameCheck = "FAIL";
        }
    }

    // =====================================================
    // TURNOVER COMPLIANCE
    // =====================================================

    const requiredTurnover = 100000000;

    let turnoverCompliance = "REVIEW";
    let turnoverReason = "";

    if (bidderTurnover !== null) {

        if (bidderTurnover >= requiredTurnover) {
            turnoverCompliance = "PASS";
        }
        else {
            turnoverCompliance = "FAIL";
            turnoverReason =
                "Bidder turnover is below the tender requirement.";
        }

    }
    else {

        turnoverCompliance = "REVIEW";
        turnoverReason =
            "Turnover information was not found.";
    }

    // =====================================================
    // OEM AUTHORIZATION COMPLIANCE
    // =====================================================

    let oemCompliance = "REVIEW";
    let oemReason = "";

    if (oemExpiryDate) {

        const parts = oemExpiryDate.split("/");

        if (parts.length === 3) {

            const day = Number(parts[0]);
            const month = Number(parts[1]) - 1;
            const year = Number(parts[2]);

            const expiryDate = new Date(
                year,
                month,
                day
            );

            // Fixed evaluation date for SIH demo
            const evaluationDate = new Date(
                2026,
                8,
                13
            );

            if (expiryDate >= evaluationDate) {

                oemCompliance = "PASS";

            }
            else {

                oemCompliance = "FAIL";

                oemReason =
                    "OEM authorization has expired.";
            }

        }
        else {

            oemCompliance = "REVIEW";

            oemReason =
                "Invalid expiry date format.";
        }

    }
    else {

        oemCompliance = "REVIEW";

        oemReason =
            "Authorization expiry date was not found.";
    }

    // =====================================================
    // EXPERIENCE COMPLIANCE
    // =====================================================

    const requiredContracts = 3;

    let experienceCompliance = "REVIEW";
    let experienceReason = "";

    if (experienceContracts !== null) {

        if (experienceContracts >= requiredContracts) {

            experienceCompliance = "PASS";

        }
        else {

            experienceCompliance = "FAIL";

            experienceReason =
                "Bidder has fewer completed contracts than required.";
        }

    }
    else {

        experienceCompliance = "REVIEW";

        experienceReason =
            "Experience information was not found.";
    }

    // =====================================================
    // BLACKLISTING COMPLIANCE
    // =====================================================

    let blacklistingCompliance = "REVIEW";
    let blacklistingReason = "";

    if (blacklistingStatus === "CLEAR") {

        blacklistingCompliance = "PASS";

    }
    else if (blacklistingStatus === "BLACKLISTED") {

        blacklistingCompliance = "FAIL";

        blacklistingReason =
            "Bidder is blacklisted or debarred.";

    }
    else {

        blacklistingCompliance = "REVIEW";

        blacklistingReason =
            "Blacklisting information was not found.";
    }

    // =====================================================
    // OVERALL SUMMARY
    // =====================================================

    const checks = [
        companyNameCheck,
        turnoverCompliance,
        oemCompliance,
        experienceCompliance,
        blacklistingCompliance
    ];

    const passCount = checks.filter(
        check => check === "PASS"
    ).length;

    const failCount = checks.filter(
        check => check === "FAIL"
    ).length;

    const reviewCount = checks.filter(
        check => check === "REVIEW"
    ).length;

    let overallStatus;

    if (failCount > 0) {

        overallStatus =
            "HIGH RISK / NON-COMPLIANT";

    }
    else if (reviewCount > 0) {

        overallStatus =
            "MANUAL REVIEW REQUIRED";

    }
    else {

        overallStatus =
            "COMPLIANT";
    }

    // =====================================================
    // CREATE RESULT OBJECT
    // =====================================================

    const results = {

        bidderName:
            gstCompany ||
            udyamCompany ||
            "Unknown Bidder",

        documents,

        companyNameCheck,
        gstCompany,
        udyamCompany,

        requiredTurnover,
        bidderTurnover,
        turnoverCompliance,
        turnoverReason,

        oemExpiryDate,
        oemCompliance,
        oemReason,

        requiredContracts,
        experienceContracts,
        experienceCompliance,
        experienceReason,

        blacklistingStatus,
        blacklistingCompliance,
        blacklistingReason,

        passCount,
        failCount,
        reviewCount,

        overallStatus
    };

    // Send results to dashboard
    res.render("result", {
        results
    });
});

// ===============================
// START SERVER
// ===============================
app.get("/team", (req, res) => {
    res.render("team");
});

app.listen(PORT, () => {

    console.log(
        `Server running at http://localhost:${PORT}`
    );

});