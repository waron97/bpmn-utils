const fs = require('fs');
const path = require('path');
const os = require('os');
const xml2js = require('xml2js');

// Configuration
const INPUT_FILE = 'bpmn.xml';
const OUTPUT_DIR = path.join(process.cwd(), 'src');
const INCREMENT_STEP = 5;

// Template files configuration
// We use os.homedir() to resolve "~" safely across operating systems
const HOME_DIR = os.homedir();
const TEMPLATE_SOURCE_DIR = path.join(
    HOME_DIR,
    'codebase/sorgenia/pb/template/src'
);

const SPECIAL_FILES = [
    {
        src: path.join(TEMPLATE_SOURCE_DIR, '00_template.js'),
        dest: '0000_template.js',
    },
    {
        src: path.join(TEMPLATE_SOURCE_DIR, '00_functions.js'),
        dest: '0000_functions.js',
    },
];

// Helper function to slugify the task name
const slugify = (text) => {
    return text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/[\s\W-]+/g, '_') // Replace spaces and non-word chars with _
        .replace(/^_|_$/g, ''); // Remove leading/trailing _
};

// Helper to pad numbers with leading zeros
const padNumber = (num) => {
    return num.toString().padStart(4, '0');
};

const copySpecialFiles = () => {
    console.log('--- Copying Special Files ---');
    SPECIAL_FILES.forEach((file) => {
        const destPath = path.join(OUTPUT_DIR, file.dest);

        // Check if source exists before attempting copy
        if (!fs.existsSync(file.src)) {
            console.warn(`[WARNING] Source file not found: ${file.src}`);
            return;
        }

        try {
            fs.copyFileSync(file.src, destPath);
            console.log(`Copied: ${file.dest}`);
        } catch (err) {
            console.error(`[ERROR] Failed to copy ${file.src}:`, err.message);
        }
    });
    console.log('-----------------------------');
};

// Main execution
const processFile = () => {
    // 1. Ensure output directory exists
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // 2. Copy special files first
    copySpecialFiles();

    // 3. Read the XML file
    fs.readFile(INPUT_FILE, 'utf8', (err, data) => {
        if (err) {
            console.error(`Error reading file: ${INPUT_FILE}`, err);
            return;
        }

        // 4. Parse XML to Object
        const parser = new xml2js.Parser();
        parser.parseString(data, (parseErr, result) => {
            if (parseErr) {
                console.error('Error parsing XML:', parseErr);
                return;
            }

            try {
                const definitions = result.definitions;
                let processParams = definitions.process;

                if (!processParams || processParams.length === 0) {
                    console.error('No <process> definition found in XML.');
                    return;
                }

                const processNode = processParams[0];

                if (!processNode.scriptTask) {
                    console.log(
                        'No <scriptTask> elements found in the process.'
                    );
                    return;
                }

                let sequenceCounter = 0;

                processNode.scriptTask.forEach((task) => {
                    sequenceCounter += INCREMENT_STEP;

                    // Get Attributes
                    const attrs = task.$ || {};
                    const taskName = attrs.name || 'unnamed_script';

                    // Extract Script Content
                    let scriptContent = '';
                    if (task.script && task.script.length > 0) {
                        scriptContent = task.script[0];
                    }

                    // Generate Filename
                    const sequenceStr = padNumber(sequenceCounter);
                    const nameSlug = slugify(taskName);
                    const fileName = `${sequenceStr}_${nameSlug}.js`;
                    const filePath = path.join(OUTPUT_DIR, fileName);

                    // Add Header comment
                    const fileContent = `${scriptContent.trim()}\n`;

                    // Write File
                    fs.writeFileSync(filePath, fileContent);
                    console.log(`Generated: src/${fileName}`);
                });

                console.log(
                    `\nSuccessfully extracted ${processNode.scriptTask.length} scripts to ./src`
                );

                // Rewrite bpmn.xml with consistent formatting (same as pack.js)
                const builder = new xml2js.Builder({
                    cdata: true,
                    renderOpts: { pretty: true, indent: '  ', newline: '\n' },
                });
                const xml = builder.buildObject(result);
                fs.writeFileSync(INPUT_FILE, xml);
                console.log(`Rewrote ${INPUT_FILE} with consistent formatting`);
            } catch (e) {
                console.error('Error processing parsed XML structure:', e);
            }
        });
    });
};

fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
processFile();
