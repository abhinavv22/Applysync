
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const pemPath = process.argv[2];
if (!pemPath) {
    console.error('Usage: node get_manifest_key.js <path_to_pem>');
    process.exit(1);
}

try {
    const privateKeyPem = fs.readFileSync(pemPath, 'utf8');
    
    // Extract public key from private key
    const publicKey = crypto.createPublicKey(privateKeyPem);
    
    // Export public key in DER format
    const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });
    
    // Convert to base64
    const manifestKey = publicKeyDer.toString('base64');
    
    console.log('\n--- MANIFEST KEY ---');
    console.log(manifestKey);
    console.log('--------------------\n');

    // Also compute the Extension ID for verification
    const hash = crypto.createHash('sha256').update(publicKeyDer).digest('hex');
    let extensionId = '';
    for (let i = 0; i < 32; i++) {
        extensionId += String.fromCharCode(hash.charCodeAt(i) + (hash.charCodeAt(i) < 58 ? 49 : 10));
    }
    console.log('Predicted Extension ID:', extensionId);

} catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
}
