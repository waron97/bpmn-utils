const fs = require('fs');
const path = require('path');
const xml2js = require('xml2js');

// Configuration
const INPUT_FILE = 'bpmn.xml';
const OUTPUT_FILE = 'packed.xml'; // Name of the new file to be created
const SRC_DIR = path.join(process.cwd(), 'src');
const INCREMENT_STEP = 5;

// Helper function to slugify task name (Must match the extraction script exactly)
const slugify = (text) => {
    return text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/[\s\W-]+/g, '_')
        .replace(/^_|_$/g, '');
};

// Helper to pad numbers (Must match the extraction script exactly)
const padNumber = (num) => {
    return num.toString().padStart(4, '0');
};

const processFile = () => {
    // 1. Read the original XML
    fs.readFile(INPUT_FILE, 'utf8', (err, data) => {
        if (err) {
            console.error(`Error reading file: ${INPUT_FILE}`, err);
            return;
        }

        // 2. Parse XML
        const parser = new xml2js.Parser();
        parser.parseString(data, (parseErr, result) => {
            if (parseErr) {
                console.error('Error parsing XML:', parseErr);
                return;
            }

            try {
                // Navigate to process definition
                const definitions = result.definitions;
                let processParams = definitions.process;

                if (!processParams || processParams.length === 0) {
                    console.error('No <process> definition found in XML.');
                    return;
                }

                const processNode = processParams[0];

                if (!processNode.scriptTask) {
                    console.log('No <scriptTask> elements found to update.');
                    return;
                }

                let sequenceCounter = 0;
                let updatedCount = 0;

                // 3. Iterate through Script Tasks in the XML
                processNode.scriptTask.forEach((task) => {
                    sequenceCounter += INCREMENT_STEP;

                    // Reconstruct the filename based on the task metadata
                    const attrs = task.$ || {};
                    const taskName = attrs.name || 'unnamed_script';
                    const sequenceStr = padNumber(sequenceCounter);
                    const nameSlug = slugify(taskName);

                    const fileName = `${sequenceStr}_${nameSlug}.js`;
                    const filePath = path.join(SRC_DIR, fileName);

                    // 4. Check if the local file exists
                    if (fs.existsSync(filePath)) {
                        let localCode = fs.readFileSync(filePath, 'utf8');

                        // Remove the header comment we added during extraction (optional but cleaner)
                        // It removes the first line if it starts with "//"
                        const lines = localCode.split('\n');
                        if (lines.length > 0 && lines[0].startsWith('//')) {
                            lines.shift(); // Remove first line
                            // Remove empty lines at the start left behind
                            while (lines.length > 0 && lines[0].trim() === '') {
                                lines.shift();
                            }
                            localCode = lines.join('\n');
                        }

                        // 5. Update the XML Object
                        // xml2js expects the content to be in an array
                        task.script = [localCode];
                        updatedCount++;
                        console.log(
                            `Updated task "${taskName}" from file ${fileName}`
                        );
                    } else {
                        console.warn(
                            `Skipping "${taskName}": File ${fileName} not found.`
                        );
                    }
                });

                // 6. Build the new XML
                // cdata: true ensures that code containing characters like '<' or '&' is wrapped in CDATA
                const builder = new xml2js.Builder({
                    cdata: true,
                    renderOpts: { pretty: true, indent: '  ', newline: '\n' },
                });
                const xml = builder.buildObject(result);

                // 7. Write output file
                fs.writeFileSync(OUTPUT_FILE, xml);
                console.log(`\nSuccess! Updated ${updatedCount} scripts.`);
                console.log(`New XML written to: ${OUTPUT_FILE}`);
            } catch (e) {
                console.error('Error processing parsed XML structure:', e);
            }
        });
    });
};

processFile();
