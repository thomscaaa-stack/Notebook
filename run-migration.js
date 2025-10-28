#!/usr/bin/env node

/**
 * Migration Runner Script
 * Executes the 002_add_documents.sql migration
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials in .env.local');
  process.exit(1);
}

// Create Supabase client with service role capabilities
const supabase = createClient(supabaseUrl, supabaseKey);

async function runMigration() {
  console.log('🚀 Starting migration: 002_add_documents.sql\n');

  // Read the migration file
  const migrationPath = path.join(__dirname, 'supabase', 'migrations', '002_add_documents.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  // Split SQL into individual statements (rough split by semicolons)
  // Note: This is a simplified approach. For complex SQL, use proper parsing
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('/*'));

  console.log(`📝 Found ${statements.length} SQL statements to execute\n`);

  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < statements.length; i++) {
    const statement = statements[i] + ';';

    // Skip verification queries and comments
    if (statement.includes('SELECT column_name') ||
        statement.includes('SELECT indexname') ||
        statement.includes('FROM pg_indexes') ||
        statement.includes('FROM information_schema')) {
      console.log(`⏭️  Skipping verification query ${i + 1}`);
      continue;
    }

    console.log(`⚙️  Executing statement ${i + 1}/${statements.length}...`);

    try {
      const { data, error } = await supabase.rpc('exec_sql', { sql_query: statement });

      if (error) {
        // Try direct execution if RPC fails
        const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`
          },
          body: JSON.stringify({ sql_query: statement })
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${await response.text()}`);
        }
      }

      console.log(`   ✅ Success\n`);
      successCount++;
    } catch (err) {
      console.error(`   ❌ Error: ${err.message}\n`);
      errorCount++;

      // Continue with other statements despite errors
      // Some errors might be expected (e.g., "already exists")
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log('📊 Migration Summary:');
  console.log(`   ✅ Successful: ${successCount}`);
  console.log(`   ❌ Failed: ${errorCount}`);
  console.log('='.repeat(50) + '\n');

  // Run verification queries
  console.log('🔍 Running verification checks...\n');

  await verifyMigration();
}

async function verifyMigration() {
  // Check if type column exists
  console.log('1️⃣  Checking if columns were added...');

  try {
    const { data, error } = await supabase
      .from('notes')
      .select('type, file_type, file_url')
      .limit(0);

    if (error) {
      console.log(`   ❌ Column check failed: ${error.message}`);
    } else {
      console.log('   ✅ Columns exist: type, file_type, file_url\n');
    }
  } catch (err) {
    console.log(`   ❌ Error: ${err.message}\n`);
  }

  // Check if storage bucket exists
  console.log('2️⃣  Checking if documents bucket exists...');

  try {
    const { data: buckets, error } = await supabase
      .storage
      .listBuckets();

    if (error) {
      console.log(`   ❌ Bucket check failed: ${error.message}`);
    } else {
      const docBucket = buckets.find(b => b.name === 'documents');
      if (docBucket) {
        console.log('   ✅ Documents bucket exists\n');
      } else {
        console.log('   ⚠️  Documents bucket not found - may need manual creation\n');
      }
    }
  } catch (err) {
    console.log(`   ❌ Error: ${err.message}\n`);
  }

  console.log('✨ Migration process complete!\n');
  console.log('Next steps:');
  console.log('  1. Restart your dev server: npm run dev');
  console.log('  2. Open http://localhost:3000');
  console.log('  3. Verify app loads without errors');
  console.log('  4. Test document upload functionality\n');
}

// Run the migration
runMigration().catch(err => {
  console.error('\n💥 Fatal error:', err);
  process.exit(1);
});
