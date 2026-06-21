// cli.js
const { init } = require('@heyputer/puter.js/src/init.cjs');
const puter = init(process.env.PUTER_AUTH_TOKEN);
const readline = require('readline/promises');
const { stdin: input, stdout: output } = require('process');

async function startChatCLI() {
    const rl = readline.createInterface({ input, output });
    
    console.clear();
    console.log("=========================================");
    console.log("        Puter AI CLI Interactive         ");
    console.log("  (Type 'exit' or 'quit' to close the app) ");
    console.log("=========================================\n");

    while (true) {
        const userInput = await rl.question('\x1b[36mYou:\x1b[0m ');

        if (userInput.toLowerCase() === 'exit' || userInput.toLowerCase() === 'quit') {
            console.log('\nGoodbye!');
            break;
        }

        if (!userInput.trim()) continue;

        try {
            // Write thinking state
            process.stdout.write('\x1b[2mAI is thinking...\x1b[0m');

            const response = await puter.ai.chat(userInput, { model: 'claude-opus-4-8' });

            // FIX: Erase the "AI is thinking..." message cleanly
            process.stdout.clearLine(0);
            process.stdout.cursorTo(0);

            const aiResponse = response.message.content[0].text;
            console.log(`\n\x1b[32mAI:\x1b[0m ${aiResponse}\n`);
            
        } catch (error) {
            // FIX: Clear line on error too
            process.stdout.clearLine(0);
            process.stdout.cursorTo(0);
            console.error(`\n\x1b[31mError:\x1b[0m ${error.message}\n`);
        }
    }

    rl.close();
}

startChatCLI();