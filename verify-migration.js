#!/usr/bin/env node

/**
 * Migration Verification Script
 * Checks if 002_add_documents.sql migration was successful
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

async function verify() {
  console.log('🔍 Verifying migration 002_add_documents.sql...\n');

  let allPassed = true;

  // Test 1: Check if we can query with the new columns
  console.log('1️⃣  Checking if "type" column exists...');
  try {
    const { data, error } = await supabase
      .from('notes')
      .select('id, type, file_type, file_url, original_filename, file_size_bytes, extraction_status')
      .limit(1);

    if (error) {
      console.log(`   ❌ FAILED: ${error.message}\n`);
      allPassed = false;
    } else {
      console.log('   ✅ SUCCESS: All new columns exist (type, file_type, file_url, etc.)\n');
    }
  } catch (err) {
    console.log(`   ❌ FAILED: ${err.message}\n`);
    allPassed = false;
  }

  // Test 2: Check if storage bucket exists
  console.log('2️⃣  Checking if "documents" storage bucket exists...');
  try {
    const { data: buckets, error } = await supabase.storage.listBuckets();

    if (error) {
      console.log(`   ❌ FAILED: ${error.message}\n`);
      allPassed = false;
    } else {
      const docBucket = buckets.find(b => b.name === 'documents');
      if (docBucket) {
        console.log('   ✅ SUCCESS: Documents bucket exists\n');
        console.log(`      - Public: ${docBucket.public}`);
        console.log(`      - File size limit: ${docBucket.file_size_limit / 1024 / 1024}MB\n`);
      } else {
        console.log('   ❌ FAILED: Documents bucket not found\n');
        allPassed = false;
      }
    }
  } catch (err) {
    console.log(`   ❌ FAILED: ${err.message}\n`);
    allPassed = false;
  }

  // Test 3: Try to query documents (should return empty array, not error)
  console.log('3️⃣  Testing document query (GET /api/documents)...');
  try {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .eq('type', 'document')
      .order('created_at', { ascending: false });

    if (error) {
      console.log(`   ❌ FAILED: ${error.message}\n`);
      allPassed = false;
    } else {
      console.log(`   ✅ SUCCESS: Query returned ${data.length} documents\n`);
    }
  } catch (err) {
    console.log(`   ❌ FAILED: ${err.message}\n`);
    allPassed = false;
  }

  // Summary
  console.log('='.repeat(50));
  if (allPassed) {
    console.log('✅ All verification checks passed!');
    console.log('='.repeat(50));
    console.log('\nNext steps:');
    console.log('  1. Start dev server: npm run dev');
    console.log('  2. Open http://localhost:3000');
    console.log('  3. The app should load without console errors');
    console.log('  4. Try uploading a document to test the feature\n');
    process.exit(0);
  } else {
    console.log('❌ Some verification checks failed');
    console.log('='.repeat(50));
    console.log('\nPlease check:');
    console.log('  - Did you run the full migration SQL in Supabase Dashboard?');
    console.log('  - Check for errors in the SQL Editor execution log');
    console.log('  - You may need to manually create the storage bucket\n');
    process.exit(1);
  }
}

verify();
