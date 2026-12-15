@project @clientAssets @assetGroups
Feature: Project asset groups

  Background:
    Given I am logged in
    When I navigate to the project Client Assets module
    Then the asset groups home should be visible

  Scenario: Create an asset group
    When I create an asset group
    Then the created asset group card should be visible

  Scenario: Blank asset group name is blocked
    When I try to create an asset group without a name
    Then the asset group dialog should stay open with a required field message

  Scenario: Search asset groups by name
    When I create an asset group
    And I search asset groups for the created group
    Then the created asset group card should be visible
    When I search asset groups for a name that does not exist
    Then no asset group card should match the search

  Scenario: Rename an asset group
    When I create an asset group
    And I rename the created asset group
    Then the created asset group card should be visible

  Scenario: Delete an empty asset group
    When I create an asset group
    And I delete the created asset group
    Then I should see the asset group deleted

  Scenario: Open an asset group
    When I create an asset group
    And I open the created asset group
    Then the asset group should be open

  Scenario: A group with an asset request cannot be deleted
    When I create an asset group
    And I open the created asset group
    And I click Request Asset
    And I select the first listed asset and click Select Asset
    And I enter requested quantity and approximate return time for the asset request
    And I submit the asset request
    Then I should see the asset request status as "Requested"
    When I return to the asset groups list
    And I delete the created asset group
    Then I should see the asset group cannot be deleted because it has requests
