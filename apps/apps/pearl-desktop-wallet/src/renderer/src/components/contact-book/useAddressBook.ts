import {useCallback, useEffect, useMemo, useState} from 'react';
import {useContactsStore} from '../../store/contactsStore';
import {defaultHardwareAccountName} from '../../lib/accounts.ts';
import {
  pearlTaprootScriptFromAddress,
  type HardwareWalletVendor,
  type PearlNetwork,
} from '../../lib/hardwareWallet.ts';
import {listStoredHardwareAccounts} from '../../lib/hardwareWalletStorage.ts';
import type {Contact} from '../../../../types/app-bridge';

export type KnownAddressSource = 'contact' | 'hardware';

export interface KnownAddress {
  address: string;
  label: string;
  source: KnownAddressSource;
  contact?: Contact;
}

const PEARL_NETWORKS: PearlNetwork[] = ['mainnet', 'testnet'];
const HARDWARE_VENDORS: HardwareWalletVendor[] = ['ledger', 'trezor'];

function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

function listKnownHardwareAddresses(): KnownAddress[] {
  const entries = new Map<string, KnownAddress>();

  for (const network of PEARL_NETWORKS) {
    for (const vendor of HARDWARE_VENDORS) {
      for (const account of listStoredHardwareAccounts(network, vendor)) {
        const key = normalizeAddress(account.address);
        if (entries.has(key)) continue;

        const networkSuffix = account.network === 'testnet' ? ' (testnet)' : '';
        const accountName = account.label?.trim() || defaultHardwareAccountName(account);
        entries.set(key, {
          address: account.address,
          label: `${accountName}${networkSuffix}`,
          source: 'hardware',
        });
      }
    }
  }

  return [...entries.values()];
}

export async function validatePearlAddress(address: string): Promise<boolean> {
  return PEARL_NETWORKS.some(network => {
    try {
      pearlTaprootScriptFromAddress(address.trim(), network);
      return true;
    } catch {
      return false;
    }
  });
}

export function useAddressBook() {
  const {contacts, hasLoadedContacts, loadContacts} = useContactsStore();
  const [myAddressEntries] = useState(listKnownHardwareAddresses);

  useEffect(() => {
    if (!hasLoadedContacts) {
      loadContacts();
    }
  }, [hasLoadedContacts, loadContacts]);

  const contactEntries = useMemo<KnownAddress[]>(
    () =>
      contacts.map(contact => ({
        address: contact.address,
        label: contact.name,
        source: 'contact' as const,
        contact,
      })),
    [contacts]
  );

  // Contacts take precedence over own addresses when both match, so a named
  // entry always wins in recognition.
  const resolveAddress = useCallback(
    (input: string): KnownAddress | null => {
      const normalized = normalizeAddress(input);
      if (!normalized) {
        return null;
      }
      return (
        contactEntries.find(entry => normalizeAddress(entry.address) === normalized) ??
        myAddressEntries.find(entry => normalizeAddress(entry.address) === normalized) ??
        null
      );
    },
    [contactEntries, myAddressEntries]
  );

  return {
    contacts,
    contactEntries,
    myAddressEntries,
    resolveAddress,
  };
}
